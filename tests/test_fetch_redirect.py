from sfdeals import util


def test_strip_default_port():
    assert util.strip_default_port("https://s3.amazonaws.com:443/b/k.csv?X-Amz-Signature=ab%2Fc") == "https://s3.amazonaws.com/b/k.csv?X-Amz-Signature=ab%2Fc"
    assert util.strip_default_port("http://example.org:80/x") == "http://example.org/x"


def test_other_ports_and_plain_urls_are_untouched():
    for u in ("https://example.org/x?y=1", "https://example.org:8443/x", "http://example.org:443/x", "https://user@example.org:443/x"):
        assert util.strip_default_port(u) == u
