#!/usr/bin/env python3
"""Apply one heartbeat run's artifacts on top of the CURRENT main checkout; never touches anything outside data/.

usage: heartbeat_apply.py <artifact-dir> <base-sha> [outcome-dir]

- <artifact-dir> holds one sub-directory per matrix job (data-<market>/<market>/..., plus a runner copy of markets.json
  which is ignored: markets.json is rebuilt from the registry on this checkout).
- <base-sha> is the commit the pull jobs ran on. A market's artifact is dropped (and left to the next run) only when
  that market's own config changed on main after that commit. When shared code under sfdeals/ changed, the run's data
  is still published, with a warning: it reflects the code the run ran on, and the next run catches up. Dropping all
  58 markets on every overlapping push (runs 196, 201, 215 and 223) lost more than one run on slightly older code.
- Conflicts are impossible by construction: the caller resets to the latest origin/main before every attempt,
  so fresh data simply replaces data/<market>/ files."""
import datetime as dt
import json
import shutil
import subprocess
import sys
from pathlib import Path

art, base = Path(sys.argv[1]), sys.argv[2]
SKIP_CODE = ("sfdeals/metro/configs/", "sfdeals/site.py", "sfdeals/pilot/", "sfdeals/pages_functions/")


def git(*a):
    return subprocess.run(["git", *a], check=True, capture_output=True, text=True).stdout


try:
    changed = [f for f in git("diff", "--name-only", base, "HEAD").split("\n") if f]
except subprocess.CalledProcessError:  # base not in history (force push): treat everything as changed
    changed = ["sfdeals/__force__.py"]
shared = [f for f in changed if (f.startswith("sfdeals/") and not f.startswith(SKIP_CODE)) or f in ("config.json", "requirements.txt")]
if shared:
    print(f"::warning title=heartbeat::shared code changed on main since {base[:7]} ({shared[:5]}); publishing this run's data anyway (it reflects the code it ran on; the next run catches up)")
applied = None
published, dropped = [], []
for d in sorted(p for p in art.glob("data-*") if p.is_dir()):
    key = d.name[len("data-"):]
    src = d / key if (d / key).is_dir() else d  # artifact root is data/ (with markets.json) or data/<market> alone
    if not (src / "leads.json").exists():
        dropped.append(key)
        continue
    if f"sfdeals/metro/configs/{key}.json" in changed:
        print(f"::warning title=heartbeat {key}::config changed on main since this run started; keeping main's data")
        dropped.append(key)
        continue
    dst = Path("data") / key
    dst.mkdir(parents=True, exist_ok=True)
    for f in src.rglob("*"):
        if f.is_file():
            t = dst / f.relative_to(src)
            t.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, t)
    published.append(key)
print(f"heartbeat: published {len(published)} markets, dropped {len(dropped)}: {dropped}")

# A killed or timed-out pull never reaches score.run, so it cannot stamp its own leads.json stale.
# The recorded outcome survives the kill. Keep the leads themselves and mark only their freshness.
if len(sys.argv) > 3:
    outcomes = Path(sys.argv[3])
    for o in sorted(outcomes.glob("outcome-*")) if outcomes.is_dir() else []:
        key = o.name[len("outcome-"):]
        result = o / key
        if not result.is_file():
            continue
        outcome = result.read_text().strip() or "failure"
        if outcome == "success" or f"sfdeals/metro/configs/{key}.json" in changed:
            continue
        config = Path("sfdeals/metro/configs") / f"{key}.json"
        if config.exists() and json.loads(config.read_text()).get("blocked"):
            continue
        path = Path("data") / key / "leads.json"
        if not path.exists():
            continue
        leads = json.loads(path.read_text())
        if not isinstance(leads, dict) or leads.get("stale_since"):
            continue  # preserve a stale stamp already written by the source guard
        sources_path = Path("data") / key / "sources.json"
        sources = json.loads(sources_path.read_text()) if sources_path.exists() else {}
        failed = sorted(k for k, v in sources.items() if isinstance(v, dict) and v.get("status") == "failed")
        reason = f"heartbeat pull did not succeed (outcome={outcome}; failed, crashed or timed out)"
        if failed:
            reason += "; failed sources: " + ", ".join(failed)
        leads["stale_since"] = leads.get("updated") or leads.get("as_of") or dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        leads["stale_reason"] = reason[:300]
        path.write_text(json.dumps(leads, indent=1, ensure_ascii=False) + "\n")
        print(f"heartbeat {key}: {reason}; kept previous leads, marked stale")
