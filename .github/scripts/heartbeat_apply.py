#!/usr/bin/env python3
"""Apply one heartbeat run's artifacts on top of the CURRENT main checkout; never touches anything outside data/.

usage: heartbeat_apply.py <artifact-dir> <base-sha>

- <artifact-dir> holds one sub-directory per matrix job (data-<market>/<market>/..., plus a runner copy of markets.json
  which is ignored: markets.json is rebuilt from the registry on this checkout).
- <base-sha> is the commit the pull jobs ran on. A market's artifact is dropped (and left to the next run) when the
  market's own config, or shared code under sfdeals/, changed on main after that commit: a run that started on old
  code or config must never overwrite data produced under the new one.
- Conflicts are impossible by construction: the caller resets to the latest origin/main before every attempt,
  so fresh data simply replaces data/<market>/ files."""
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
    print(f"::warning title=heartbeat::shared code changed on main since {base[:7]} ({shared[:5]}); this run's data is dropped, the next run republishes")
    applied = []
else:
    applied = None
published, dropped = [], []
for d in sorted(p for p in art.glob("data-*") if p.is_dir()):
    key = d.name[len("data-"):]
    src = d / key if (d / key).is_dir() else d  # artifact root is data/ (with markets.json) or data/<market> alone
    if applied == [] or not (src / "leads.json").exists():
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
