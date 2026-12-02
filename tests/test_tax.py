import datetime as dt
import json

import fitz
import pytest

from sfdeals.pilot import tax, run as core


def notice_pdf():
    doc=fitz.open();page=doc.new_page(width=719.28,height=959.04)
    page.insert_text((20,40),'NOTICE OF IMPENDING POWER TO SELL TAX DEFAULTED PROPERTY',fontsize=8)
    page.insert_text((20,55),'Amount due June 30, 2026',fontsize=8)
    for y,offset,item,pid,owner,addr,amount in [
        (210,0,'NO.1','036-221-13','OWNER ONE','714 S HARBOR BL ANAHEIM','$767.94'),
        (210,341.286,'NO.105','386-571-14','OWNER TWO','836 ANGUS AV ORANGE','$54,347.46'),
        (225,0,'NO.2','939-630-17','OWNER THREE','32 OCEAN VISTA NEWPORT BEACH','$13,462.30')]:
        for x,text in [(19.75,item),(38.56,pid),(67.56 if offset==0 else 65,owner),(206.39 if offset==0 else 196.8,addr),(330,amount)]:
            page.insert_text((x+offset,y),text,fontsize=4)
    data=doc.tobytes();doc.close();return data


def test_pdf_parser_keeps_two_column_rows_separate():
    rows=tax.parse_power(notice_pdf(),{**tax.NOTICES[0],'expected':3})
    by={r['apn']:r for r in rows}
    assert by['03622113']['owner']=='OWNER ONE'
    assert by['38657114']['notice_amount']==54347.46
    assert by['93963017']['notice_address']=='32 OCEAN VISTA NEWPORT BEACH'
    assert all('OWNER TWO' not in r['notice_address'] for r in rows)


def test_pdf_parser_rejects_incomplete_or_changed_layout():
    with pytest.raises(ValueError,match='reconciliation'):
        tax.parse_power(notice_pdf(),{**tax.NOTICES[0],'expected':4})
    doc=fitz.open();p=doc.new_page();p.insert_text((50,50),'Unrelated PDF')
    with pytest.raises(ValueError,match='heading'):
        tax.parse_power(doc.tobytes(),tax.NOTICES[0])


def test_three_year_suffix_is_not_guessed():
    doc=fitz.open();p=doc.new_page();p.insert_text((20,20),'Section 3371 9/30/2026',fontsize=8)
    p.insert_text((20,50),'899-283-45.00    Owner One    Address Not Available     $924.87',fontsize=8)
    rows=tax.parse_three_year(doc.tobytes(),{**tax.NOTICES[1],'expected':1})
    assert rows[0]['apn']=='' and rows[0]['raw_apn']=='899-283-45.00'


def lead():
    return {'apn':'12345678','addr':'1 MAIN ST','owner':'SMITH, JANE TR FAMILY TRUST',
        'year':1970,'bedrooms':3,'parcel_source_url':'https://example.invalid','zip':'92801','mail_zip':'92618',
        'signals':{'tax_default':[{'kind':'impending_power','date':'2026-06-30','published':'2026-06-01'}]}}


def test_qualification_and_ranking_require_tax_and_residential_evidence():
    p=tax.assess(lead(),dt.date(2026,12,2))
    assert p['eligible'] and p['score']==60 and 'unverified' in p['current_tax_status']
    assert not p['residential_verified']
    p=lead();p['signals']={'code':[{'case':'A'}]};tax.assess(p)
    assert not p['eligible'] and p['score']==0 and 'no official tax-default notice' in p['qualification_reasons']
    p=lead();p['bedrooms']=None;tax.assess(p);assert not p['eligible']
    p=lead();p['owner']='ACME LLC';tax.assess(p);assert not p['eligible']
    p=lead();p['owner']='CITY OF ANAHEIM';tax.assess(p);assert not p['eligible']
    p=lead();p['apn']='89912345';tax.assess(p);assert not p['eligible']
    p=lead();tax.assess(p,dt.date(2028,1,1));assert not p['eligible'] and p['score']==0
    p=lead();p['signals']['tax_default'][0]['date']='2030-01-01';tax.assess(p,dt.date(2026,12,2));assert not p['eligible'] and p['score']==0


def test_overlapping_tax_notices_are_not_double_counted():
    p=lead();p['signals']['tax_default'].append({'kind':'three_year','date':'2026-09-30','published':'2026-09-07'})
    p['signals']['code']=[{'case':'A'},{'case':'A'}]
    tax.assess(p,dt.date(2026,12,2));assert p['score']==75
    assert sum(c['points'] for c in p['score_breakdown'])==p['score']


def test_tax_failure_never_overwrites_last_good_leads(tmp_path,monkeypatch):
    monkeypatch.setattr(core,'OUT',tmp_path);d=tmp_path/'orange';d.mkdir();file=d/'distress.json';file.write_text('{"leads":[{"tag":"saved"}]}')
    monkeypatch.setattr(tax,'fetch',lambda _: b'not a pdf')
    with pytest.raises(Exception):tax.collect()
    assert json.loads(file.read_text())['leads'][0]['tag']=='saved'
    assert json.loads((d/'distress-coverage.json').read_text())['status']=='failed'
