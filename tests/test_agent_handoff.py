"""Cross-checks between the Python enrichment layer and the browser template answers (lib/agent-template.js).
Needs node; skipped without it. The JS answers must restate dossier values only: no invented amounts or dates."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

from sfdeals.enrich import dossier, narrative

ROOT = Path(__file__).resolve().parent.parent
NODE = shutil.which("node")
pytestmark = pytest.mark.skipif(not NODE, reason="node not installed")

CLI = """
const T=require(process.argv[1]+'/lib/agent-template.js');
const input=JSON.parse(require('fs').readFileSync(0,'utf8'));
const out=input.map(({lead,dossier})=>{
  const qs=T.leadQuestions(dossier).map(q=>q.id);
  return {tag:lead.tag, shard:T.shardOf(lead.tag), answers:Object.fromEntries(qs.map(q=>[q,T.answer({qid:q,scope:'lead',lead,dossier,pool:[lead]})]))};
});
process.stdout.write(JSON.stringify(out));
"""


def run_js(rows):
    p = subprocess.run([NODE, "-e", CLI, str(ROOT)], input=json.dumps(rows), capture_output=True, text=True, timeout=60)
    assert p.returncode == 0, p.stderr
    return json.loads(p.stdout)


def real_rows(market, n=40, deceased=None):
    d = json.loads((ROOT / f"data/{market}/leads.json").read_text())
    rows = []
    for lead in d["leads"][:n]:
        dos = dossier.build(lead, market, today=d.get("as_of"), deceased=(deceased or {}).get(str(lead["tag"])))
        dos["narrative"] = narrative.generate(dos)
        rows.append({"lead": lead, "dossier": dossier.compact(dos)})
    return rows


NUM = re.compile(r"\$[\d,]+|\d{4}-\d{2}-\d{2}")


def test_js_shard_matches_python_shard():
    rows = real_rows("stl", 60) + real_rows("sf", 60)
    for r in run_js(rows):
        assert r["shard"] == dossier.shard(r["tag"])


@pytest.mark.parametrize("market", ["stl", "sf"])
def test_template_answers_restate_only_dossier_values(market):
    rows = real_rows(market)
    out = run_js(rows)
    for row, o in zip(rows, out):
        blob = json.dumps(row["dossier"]).replace(",", "")
        for qid, a in o["answers"].items():
            assert a["kind"] == "template" and a["cost"] == 0 and a["text"]
            for tok in NUM.findall(a["text"]):
                assert tok.replace(",", "").lstrip("$") in blob, (market, o["tag"], qid, tok)
            assert not re.search(r"guarantee|same day|cash offer|fair offer|within \d+ (days|weeks)", a["text"], re.I), (qid, a["text"])


def test_estate_answer_is_unconfirmed_and_letter_only_from_real_obit_records():
    obit = json.loads((ROOT / "tests/fixtures/obit_matches_ventura_sample.json").read_text())
    slots = dossier.deceased_slots(obit)
    d = json.loads((ROOT / "data/ventura_ca/leads.json").read_text())
    leads = [x for x in d["leads"] if str(x["tag"]) in slots]
    if not leads:  # sample tags are not in this checkout's Ventura pull: use the record's own address
        m = obit["matches"][0]
        leads = [{"tag": m["tag"], "addr": m["addr"], "owner": m["owner"], "score": m["score"], "why": ["absentee"], "signals": {}, "county": "Ventura"}]
    rows = []
    for lead in leads[:2]:
        dos = dossier.build(lead, "ventura_ca", today="2026-12-11", deceased=slots.get(str(lead["tag"])))
        dos["narrative"] = narrative.generate(dos)
        rows.append({"lead": lead, "dossier": dossier.compact(dos)})
    for o in run_js(rows):
        assert "estate" in o["answers"]
        est, opener = o["answers"]["estate"]["text"], o["answers"]["opener"]["text"]
        assert "unconfirmed possible estate" in est and "Letter only" in est and "no calls" in est
        assert "Mail first, no call" in opener
