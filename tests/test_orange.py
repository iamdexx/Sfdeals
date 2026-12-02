import datetime as dt
import json
import pytest
from sfdeals.pilot import orange as oc, run as p


def record(pid='23308434'):
    return {**p.parcel({},p.COUNTIES['orange'],'2026-12-02T00:00:00Z'),'tag':'06059-'+pid,'apn':pid,'addr':'239 W SIRIUS AVE',
        'signals':{'code':[{'case':'A','date':'2026-12-01'}]}}


def test_real_owner_names_not_placeholders():
    assert oc.owner_name('  ABC  LLC ')=='ABC LLC'
    for v in ['',None,'Protected per CA code','UNKNOWN','N/A','REDACTED','Refused','Hold Parcel','Hold']:
        assert oc.owner_name(v)==''


def test_short_apn_requires_address_corroboration():
    a={'AssessmentNo':'035-143-01','SiteAddress':'912 N TOPEKA ST','MailAddress':'PO BOX 1 IRVINE 92618','SiteZip5':'92805','LandVal':'100','ImprovedVal':'200'}
    found={'03514301':[a,a]}
    r=record('3514301');r['addr']='912 N TOPEKA ST';oc.attach_parcel(r,found)
    assert r['parcel_match']=='short APN corroborated by exact situs' and r['value']==300
    assert r['mail_zip']=='92618'
    r=record('3514301');oc.attach_parcel(r,found)
    assert r['parcel_match']=='short APN/address mismatch' and not r['mail']


def test_ambiguous_parcel_is_not_guessed():
    r=record();oc.attach_parcel(r,{'23308434':[{'SiteAddress':'1 MAIN ST'},{'SiteAddress':'2 MAIN ST'}]})
    assert r['parcel_match']=='ambiguous' and not r['mail']


def test_explained_priority_deduplicates_and_does_not_claim_residential():
    r=record();r.update(mail_zip='92618',zip='92805')
    r['signals']['code'] += [{'case':'A','date':'2026-12-01'},{'case':'B','date':'2025-01-01'}]
    oc.priority(r,dt.date(2026,12,2))
    assert r['score']==65 and sum(x['points'] for x in r['score_breakdown'])==65
    assert not r['residential_verified'] and 'not confirmed distress' in r['score_kind']
    r['signals']['code']=[{'case':'C','date':'2030-01-01'}];r['mail_zip']=r['zip']
    oc.priority(r,dt.date(2026,12,2));assert r['score']==25


def test_collection_owner_selection_and_enrichment(tmp_path,monkeypatch):
    monkeypatch.setattr(p,'OUT',tmp_path)
    monkeypatch.setattr(oc,'fetch_buildings',lambda _:None)
    monkeypatch.setattr(p,'metadata',lambda _: ({},3))
    monkeypatch.setattr(p,'rows',lambda *a:iter([
        {'casenumber':'COD-1','casestatus':'Received','parcel':'23308434','address':'239 W Sirius Ave Anaheim, Ca 92802','ownername':'Old Owner','opendate':1704067200000,'closeddate':-2208988800000},
        {'casenumber':'COD-2','casestatus':'Review','parcel':'23308434','address':'239 W Sirius Ave Anaheim, Ca 92802','ownername':'New Owner','opendate':1767225600000,'closeddate':-2208988800000},
        {'casenumber':'COD-3','casestatus':'Closed','parcel':'23308434','address':'239 W Sirius Ave','ownername':'Closed','closeddate':1767225600000}
    ]))
    monkeypatch.setattr(oc,'fetch_parcels',lambda _: {'23308434':[{'AssessmentNo':'233-084-34','SiteAddress':'239 W SIRIUS AVE','MailAddress':'PO BOX 1 IRVINE 92618','SiteZip5':'92802','LandVal':'100','ImprovedVal':'200'}]})
    oc.collect()
    r=json.loads((tmp_path/'orange/cases.json').read_text())['records'][0]
    assert r['owner']=='New Owner' and r['value']==300 and r['score']>0
    assert len(r['signals']['code'])==2 and 'verify current title' in r['owner_basis']
    h=json.loads((tmp_path/'orange/cases-coverage.json').read_text())
    assert h['owners']==h['mailing_addresses']==h['scored']==1


def test_enrichment_failure_keeps_last_good_output(tmp_path,monkeypatch):
    monkeypatch.setattr(p,'OUT',tmp_path)
    monkeypatch.setattr(oc,'fetch_buildings',lambda _:None);(tmp_path/'orange').mkdir();f=tmp_path/'orange/cases.json';f.write_text('{"records":[]}')
    monkeypatch.setattr(p,'metadata',lambda _: ({},0));monkeypatch.setattr(p,'rows',lambda *a:iter([]))
    monkeypatch.setattr(oc,'fetch_parcels',lambda _: (_ for _ in ()).throw(RuntimeError('parcel source unavailable')))
    with pytest.raises(RuntimeError):oc.collect()
    assert f.read_text()=='{"records":[]}'
    assert json.loads((tmp_path/'orange/cases-coverage.json').read_text())['status']=='failed'


def test_real_close_date_overrides_active_status_and_owner_conflicts(tmp_path,monkeypatch):
    monkeypatch.setattr(p,'OUT',tmp_path)
    monkeypatch.setattr(oc,'fetch_buildings',lambda _:None)
    monkeypatch.setattr(p,'metadata',lambda _: ({},3))
    base={'casestatus':'Review','parcel':'23308434','address':'239 W Sirius Ave Anaheim, Ca 92802','opendate':1767225600000,'closeddate':-2208988800000}
    monkeypatch.setattr(p,'rows',lambda *a:iter([
        {**base,'casenumber':'A','ownername':'First'},
        {**base,'casenumber':'B','ownername':'Second'},
        {**base,'casenumber':'C','ownername':'Third','closeddate':1767225600000}
    ]))
    monkeypatch.setattr(oc,'fetch_parcels',lambda _: {})
    oc.collect()
    r=json.loads((tmp_path/'orange/cases.json').read_text())['records'][0]
    assert r['owner']=='' and 'conflicting' in r['owner_basis']
    assert len(r['signals']['code'])==2


def test_building_characteristics_require_unique_values_and_valid_year(monkeypatch):
    found={'23308434':[{'AssessmentNo':'233-084-34'}],'03504205':[{'AssessmentNo':'035-042-05'}]}
    monkeypatch.setattr(p,'metadata',lambda _: ({},3))
    monkeypatch.setattr(p,'rows',lambda *a:iter([
        {'ASSESSMENT_NO':'233-084-34','YEAR_BUILT':'1957','NBR_BEDROOMS':3},
        {'ASSESSMENT_NO':'035-042-05','YEAR_BUILT':'1958','NBR_BEDROOMS':0},
        {'ASSESSMENT_NO':'035-042-05','YEAR_BUILT':'1960','NBR_BEDROOMS':0}
    ]))
    oc.fetch_buildings(found)
    assert found['23308434'][0]['_year']==1957 and found['23308434'][0]['_beds']==3
    assert '_year' not in found['03504205'][0]
