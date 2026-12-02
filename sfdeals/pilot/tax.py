"""OC official tax-default notices: dated evidence, not a claim of current unpaid tax."""
import datetime as dt
import hashlib
import json
import re
from collections import Counter

from ..util import fetch, GOVBANK
from . import orange, run as core

NOTICES = [
    {"id":"power_2026", "url":"https://www.octreasurer.gov/sites/ttc/files/2026-09/PTS-List-Published-June2026.pdf",
     "kind":"impending_power", "date":"2026-06-30", "published":"2026-06-01", "expected":184},
    {"id":"three_year_2026", "url":"https://www.octreasurer.gov/sites/ttc/files/2026-09/Property%20TaxDefault%20List%202026.pdf",
     "kind":"three_year", "date":"2026-09-30", "published":"2026-09-07", "expected":4},
]
APN = re.compile(r"\d{3}-\d{2,3}-\d{2,3}(?:\s*\.\s*\d+)?$")
OWNER_ENTITY = re.compile(r"\b(LLC|L L C|INC|CORP|COMPANY|PARTNERS|PARTNERSHIP|ASSN|ASSOCIATION|APARTMENTS|HOUSING|SCHOOLS?|CHURCH|LP|L P|LTD)\b",re.I)


def parse_power(data, spec):
    """Read row bands in each column, never conflate adjacent left/right table entries."""
    import fitz
    out=[]
    with fitz.open(stream=data,filetype="pdf") as doc:
        for page_no,page in enumerate(doc,1):
            text=page.get_text()
            if "IMPENDING POWER TO SELL" not in text or "June 30, 2026" not in text:
                raise ValueError("Tax notice heading/date changed; review parser")
            words=page.get_text("words")
            anchors=[w for w in words if APN.fullmatch(w[4])]
            # 2026 layout: 2 equal-width table columns; offsets measured from APN column.
            for a in anchors:
                right=a[0]>page.rect.width/2
                column_left=page.rect.width/2 if right else 0
                column_right=page.rect.width if right else page.rect.width/2
                row=sorted([w for w in words if abs(w[1]-a[1])<1.0 and column_left<=w[0]<column_right],key=lambda w:w[0])
                money=[w for w in row if re.fullmatch(r"\$[\d,]+\.\d{2}",w[4])]
                if len(money)!=1:
                    raise ValueError("Tax notice row amount missing or ambiguous: "+a[4])
                # Field boundaries are stable within this specifically validated 2026 table.
                owner_end=a[0]+(158 if right else 166)
                owner=" ".join(w[4] for w in row if w[0]>a[2] and w[0]<owner_end)
                addr=" ".join(w[4] for w in row if owner_end<=w[0]<money[0][0])
                item=next((w[4] for w in row if re.fullmatch(r"NO\.\d+",w[4])),None)
                if not item or not owner or not addr:
                    raise ValueError("Tax notice row fields missing: "+a[4])
                out.append({"raw_apn":a[4],"apn":core.apn(a[4]),"owner":owner,"notice_address":addr,
                    "notice_amount":float(money[0][4][1:].replace(',','')),"item":item,"page":page_no,
                    "link":spec['url'],"date":spec['date'],"published":spec['published'],"kind":spec['kind']})
    if len(out)!=spec['expected'] or len({r['item'] for r in out})!=len(out):
        raise ValueError(f"Tax notice row reconciliation failed: {len(out)} rows")
    return out


def parse_three_year(data,spec):
    import fitz
    with fitz.open(stream=data,filetype="pdf") as d:
        text="\n".join(p.get_text(sort=True) for p in d)
    if "9/30/2026" not in text or "Section 3371" not in text:
        raise ValueError("Three-year notice date/header changed")
    rows=[]
    for line in text.splitlines():
        m=re.match(r"\s*(\d{3}-\d{3}-\d{2}\s*\.\s*\d{2})\s+(.+?)\s{2,}(Address Not Available|[A-Za-z ]+?)\s+\$([\d,]+\.\d{2})\s*$",line)
        if m:
            # A dotted tax-account suffix is not silently converted into a parcel identity.
            rows.append({"raw_apn":re.sub(r'\s','',m[1]),"apn":"","owner":m[2].strip(),"notice_address":m[3].strip(),
                "notice_amount":float(m[4].replace(',','')),"page":1,"item":str(len(rows)+1),"link":spec['url'],
                "date":spec['date'],"published":spec['published'],"kind":spec['kind']})
    if len(rows)!=spec['expected']:
        raise ValueError(f"Three-year notice reconciliation failed: {len(rows)} rows")
    return rows


def assess(p, today=None):
    """Eligibility separates hard historical distress evidence from household/property uncertainty."""
    reasons=[]
    taxes=p.get('signals',{}).get('tax_default',[])
    if not taxes: reasons.append('no official tax-default notice')
    if not p.get('parcel_source_url'):reasons.append('no unique exact parcel match')
    if not p.get('addr') or not re.match(r'^[1-9]\d*\b',p['addr']):reasons.append('no usable situs address')
    if not p.get('bedrooms') or not p.get('year'):reasons.append('residential building evidence incomplete')
    if p.get('apn','')[:3] in ('897','898','899'):reasons.append('nonstandard/mobile/possessory-interest assessment requires review')
    name=orange.owner_name(p.get('owner'))
    if not name:reasons.append('no usable published assessee')
    elif GOVBANK.search(name) or OWNER_ENTITY.search(name):reasons.append('entity/institution rather than individual/trust homeowner')
    p['qualification_reasons']=reasons
    p['eligible']=not reasons
    p['residential_verified']=False
    p['residential_evidence']='county bedroom count and year built; use/units/occupancy unverified' if p.get('bedrooms') and p.get('year') else 'not established'
    p['current_tax_status']='unverified — notice may have been redeemed since publication'
    points=[]
    if taxes:
        strongest=max(taxes,key=lambda s:50 if s['kind']=='impending_power' else 35)
        points.append({'label':'official impending-power-to-sell notice (dated, unpaid status unverified)' if strongest['kind']=='impending_power' else 'official three-year delinquency notice (dated)', 'points':50 if strongest['kind']=='impending_power' else 35})
        day=core.date_value(strongest['date']);today=today or dt.date.today()
        if not day or day>today:
            reasons.append('tax notice date missing or in the future');p['eligible']=False
        if day and 0<=(today-day).days<=120:points.append({'label':'tax evidence within 120 days','points':10})
        elif day and (today-day).days>365:reasons.append('tax evidence over one year old');p['eligible']=False
    code=p.get('signals',{}).get('code',[])
    if code:points.append({'label':'also on active-status Anaheim code-case feed','points':15})
    if p.get('mail_zip') and p.get('zip') and p['mail_zip']!=p['zip']:
        points.append({'label':'county mailing ZIP differs (not proof of absentee ownership)','points':10})
    p['score_breakdown']=points
    p['score']=sum(x['points'] for x in points) if p['eligible'] else 0
    p['why']=[x['label'] for x in points] if p['eligible'] else ['needs qualification review']
    p['score_kind']='documented-distress research priority — not a probability of sale; current taxes unverified'
    return p


def collect():
    folder=core.OUT/'orange';now=core.stamp()
    old=json.loads((folder/'distress-coverage.json').read_text()) if (folder/'distress-coverage.json').exists() else {}
    health={'status':'failed','checked_at':now,'last_success':old.get('last_success'),
        'note':'Countywide published tax-default notices, not a complete current delinquency roll. Live tax search has a CAPTCHA/session gate; no automatic current-balance verification or bypass. Qualifying parcels with published individual/trust assessees have county bedroom/year-built evidence, not verified occupancy or 1–4 units. Code-only properties are excluded.'}
    try:
        all_rows=[];sources=[]
        for spec in NOTICES:
            data=fetch(spec['url']);rows=parse_power(data,spec) if spec['kind']=='impending_power' else parse_three_year(data,spec)
            sources.append({**spec,'rows':len(rows),'sha256':hashlib.sha256(data).hexdigest(),'retrieved_at':now})
            all_rows+=rows
        grouped={};review=[]
        for r in all_rows:
            if not re.fullmatch(r'\d{8}',r['apn']):
                review.append({'raw_apn':r['raw_apn'],'reason':'tax account suffix cannot be mapped without verification','source_url':r['link']});continue
            p=grouped.setdefault(r['apn'],{**core.parcel({},core.COUNTIES['orange'],now),'apn':r['apn'],'cid':r['apn'],
                'tag':'06059-'+r['apn'],'owner':orange.owner_name(r['owner']),'owner_available':bool(orange.owner_name(r['owner'])),
                'owner_basis':'last assessee reported in official tax-default notice; verify current title','owner_as_of':r['date'],
                'source_url':r['link'],'owner_source_url':r['link'],'notice_address':r['notice_address']})
            p['signals'].setdefault('tax_default',[]).append({**r,'label':'Tax default: '+r['kind'].replace('_',' '),'sig':'tax_default','retrieved_at':now})
        found=orange.fetch_parcels(grouped.values());orange.fetch_buildings(found)
        cases_path=folder/'cases.json'
        cases=json.loads(cases_path.read_text()) if cases_path.exists() else {}
        case_records={r['apn']:r for r in cases.get('records',[]) if len(r.get('apn',''))==8 and r.get('parcel_source_url')}
        for p in grouped.values():
            orange.attach_parcel(p,found)
            p['addr']=p.get('parcel_addr') or ''
            c=case_records.get(p['apn'])
            # A stale supplementary feed cannot add current case weight.
            d=core.date_value(cases.get('updated'))
            if c and d and 0<=(dt.date.today()-d).days<=7:
                p['signals']['code']=c['signals'].get('code',[])
            assess(p)
        qualified=sorted((p for p in grouped.values() if p['eligible']),key=lambda p:(-p['score'],p['addr']))
        rejected=[{'apn':p['apn'],'reasons':p['qualification_reasons'],'source_url':p['source_url']} for p in grouped.values() if not p['eligible']]
        # Publish only after all tax rows, parcel reads and qualification checks succeed.
        core.write(folder/'distress.json',{'updated':now,'as_of':now[:10],'hot':0,'count':len(qualified),
            'leads':qualified,'published':len(qualified),'current_tax_status':'unverified; historical notices only','absentee_only':0})
        core.write(folder/'distress-review.json',{'updated':now,'records':rejected,'unmapped_accounts':review})
        health.update(status='collected',last_success=now,sources=sources,tax_notice_rows=len(all_rows),
            unique_parcels=len(grouped),qualified=len(qualified),unpaid_verified=0,
            owners=sum(bool(p['owner']) for p in qualified),mailing_addresses=sum(bool(p['mail']) for p in qualified),
            code_overlap=sum(bool(p['signals'].get('code')) for p in qualified),excluded=len(rejected),unmapped=len(review),
            exclusions=dict(Counter(reason for p in rejected for reason in p['reasons'])))
    except Exception as exc:
        health['error']=str(exc)[:350];core.write(folder/'distress-coverage.json',health);raise
    core.write(folder/'distress-coverage.json',health)
    print(json.dumps(health),flush=True)


if __name__=='__main__':collect()
