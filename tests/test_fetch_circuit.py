import urllib.request

import pytest

from sfdeals import util


class _Boom:
    calls = 0


def _patch(monkeypatch, behavior):
    class Op:
        def open(self, req, timeout=None):
            _Boom.calls += 1
            return behavior()

    monkeypatch.setattr(util.urllib.request, "build_opener", lambda *a, **k: Op())
    monkeypatch.setattr(util.time, "sleep", lambda s: None)
    _Boom.calls = 0
    util.reset_circuit()


def test_dead_host_opens_circuit_after_two_timeouts(monkeypatch):
    def timeout():
        raise TimeoutError("timed out")
    _patch(monkeypatch, timeout)
    with pytest.raises(TimeoutError):
        util.fetch("https://dead.example/a", retries=3)
    assert _Boom.calls == 2  # stopped early, not 3 attempts
    with pytest.raises(TimeoutError, match="circuit open"):
        util.fetch("https://dead.example/b")
    assert _Boom.calls == 2  # second source never touched the network
    util.reset_circuit()


def test_host_that_answered_never_opens(monkeypatch):
    class R:
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def read(self): return b"{}"
    state = {"n": 0}

    def beh():
        state["n"] += 1
        if state["n"] == 1:
            return R()
        raise TimeoutError("timed out")
    _patch(monkeypatch, beh)
    assert util.fetch("https://ok.example/a") == b"{}"
    for _ in range(3):
        with pytest.raises(TimeoutError):
            util.fetch("https://ok.example/b", retries=3)
    assert _Boom.calls == 1 + 9  # all retries still happen on a host that has answered
    util.reset_circuit()


def test_http_errors_do_not_count(monkeypatch):
    import urllib.error

    def beh():
        raise urllib.error.HTTPError("https://e.example/x", 504, "Gateway Timeout", {}, None)
    _patch(monkeypatch, beh)
    for _ in range(3):
        with pytest.raises(urllib.error.HTTPError):
            util.fetch("https://e.example/x", retries=2)
    assert _Boom.calls == 6
    util.reset_circuit()
