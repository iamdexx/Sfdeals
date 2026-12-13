#!/usr/bin/env python3
"""Per-market status for the heartbeat job summary.

usage: heartbeat_summary.py <outcome-dir>

<outcome-dir> holds one outcome-<market>/<market> file per pull job ("success" or "failure"), written by the
pull matrix. data/status.json (written just before by python -m sfdeals.status) gives each market's data state.

this run:  ok         pull succeeded and the data is fresh
           failing    pull failed (source error, 0 rows, >50% drop, crash or timeout); previous leads kept
           stale      pull succeeded but the data is stale (e.g. last good pull lags the newest market)
           no result  the pull job left no outcome (setup failed or job cancelled)
data/status.json is only read, never changed: a failing market stays visible as stale there."""
import json
import os
import sys
from pathlib import Path

out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else None
outcomes = {}
if out_dir and out_dir.is_dir():
    for d in sorted(out_dir.glob("outcome-*")):
        key = d.name[len("outcome-"):]
        f = d / key
        if f.is_file():
            outcomes[key] = f.read_text().strip() or "failure"

try:
    status = json.loads(Path("data/status.json").read_text()).get("markets", {})
except (OSError, ValueError):
    status = {}

rows, counts = [], {"ok": 0, "stale": 0, "failing": 0, "no result": 0}
for key in sorted(set(status) | set(outcomes)):
    rec = status.get(key, {})
    data = rec.get("status", "missing")
    run = outcomes.get(key)
    if run is None:
        this = "no result"
    elif run != "success":
        this = "failing"
    elif data != "ok":
        this = "stale"
    else:
        this = "ok"
    counts[this] = counts.get(this, 0) + 1
    note = rec.get("stale_reason") or ""
    failed = ", ".join(rec.get("failed_sources") or [])
    if failed and failed not in note:
        note = f"{note}; failed: {failed}" if note else f"failed: {failed}"
    note = note.replace("|", "/").replace("\n", " ")[:220]
    rows.append((this, key, data, rec.get("updated") or "", rec.get("count"), rec.get("hot"), note))

order = {"failing": 0, "no result": 1, "stale": 2, "ok": 3}
rows.sort(key=lambda r: (order.get(r[0], 9), r[1]))
head = (f"### Heartbeat market status: {counts['ok']} ok, {counts['stale']} stale, {counts['failing']} failing"
        + (f", {counts['no result']} no result" if counts["no result"] else ""))
lines = [head, "", "| market | this run | data | updated (UTC) | leads | hot | note |", "|---|---|---|---|---|---|---|"]
for this, key, data, upd, count, hot, note in rows:
    lines.append(f"| {key} | {this} | {data} | {upd} | {'' if count is None else count} | {'' if hot is None else hot} | {note} |")
text = "\n".join(lines)
print(text)
summary = os.environ.get("GITHUB_STEP_SUMMARY")
if summary:
    with open(summary, "a") as fh:
        fh.write(text + "\n")
for this, key, data, upd, count, hot, note in rows:
    if this in ("failing", "no result"):
        print(f"::warning title={key} {this}::{note or 'pull did not succeed this run'}")

# Every market failing means the run itself is broken (network, dependency, shared code), not one bad source.
if outcomes and not any(v == "success" for v in outcomes.values()):
    print(f"::error title=heartbeat::all {len(outcomes)} market pulls failed this run")
    sys.exit(1)
