"""heartbeat_apply.py: a shared-code change on main no longer drops the whole run; a changed market config still does."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / ".github/scripts/heartbeat_apply.py"


def git(repo, *a):
    return subprocess.run(["git", *a], cwd=repo, check=True, capture_output=True, text=True).stdout.strip()


def setup(tmp_path):
    repo = tmp_path / "repo"
    (repo / "sfdeals/metro/configs").mkdir(parents=True)
    (repo / "sfdeals/util.py").write_text("x = 1\n")
    (repo / "sfdeals/metro/configs/aaa_aa.json").write_text("{}")
    (repo / "sfdeals/metro/configs/bbb_bb.json").write_text("{}")
    for k in ("aaa_aa", "bbb_bb"):
        (repo / "data" / k).mkdir(parents=True)
        (repo / "data" / k / "leads.json").write_text(json.dumps([{"old": k}]))
    git(repo, "init", "-q")
    git(repo, "-c", "user.name=t", "-c", "user.email=t@t", "add", ".")
    git(repo, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base")
    base = git(repo, "rev-parse", "HEAD")
    art = tmp_path / "art"
    for k in ("aaa_aa", "bbb_bb"):
        (art / f"data-{k}" / k).mkdir(parents=True)
        (art / f"data-{k}" / k / "leads.json").write_text(json.dumps([{"new": k}]))
    return repo, base, art


def commit(repo, path, text):
    (repo / path).write_text(text)
    git(repo, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qam", "change " + path)


def apply(repo, art, base):
    return subprocess.run([sys.executable, str(SCRIPT), str(art), base], cwd=repo, check=True, capture_output=True, text=True).stdout


def leads(repo, k):
    return json.loads((repo / "data" / k / "leads.json").read_text())


def test_shared_code_change_still_publishes_every_market(tmp_path):
    repo, base, art = setup(tmp_path)
    commit(repo, "sfdeals/util.py", "x = 2\n")
    out = apply(repo, art, base)
    assert "published 2 markets, dropped 0" in out, out
    assert "publishing this run's data anyway" in out
    assert leads(repo, "aaa_aa") == [{"new": "aaa_aa"}]
    assert leads(repo, "bbb_bb") == [{"new": "bbb_bb"}]


def test_changed_market_config_still_keeps_mains_data_for_that_market(tmp_path):
    repo, base, art = setup(tmp_path)
    commit(repo, "sfdeals/util.py", "x = 2\n")
    commit(repo, "sfdeals/metro/configs/bbb_bb.json", '{"v": 2}')
    out = apply(repo, art, base)
    assert "published 1 markets, dropped 1: ['bbb_bb']" in out, out
    assert leads(repo, "aaa_aa") == [{"new": "aaa_aa"}]
    assert leads(repo, "bbb_bb") == [{"old": "bbb_bb"}]


def test_unchanged_main_publishes(tmp_path):
    repo, base, art = setup(tmp_path)
    out = apply(repo, art, base)
    assert "published 2 markets, dropped 0" in out, out
