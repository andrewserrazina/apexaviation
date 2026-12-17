"""Read-only production checks. Print one JSON record per URL, including every hop."""
import json
from pathlib import Path
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request
import xml.etree.ElementTree as ET


class ManualRedirects(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


origin = "https://apexaviationtx.com"
client = build_opener(ManualRedirects())


def trace(url):
    hops = []
    for _ in range(7):
        if url in [step["url"] for step in hops]:
            return hops, "loop"
        if urlsplit(url).hostname not in ("apexaviationtx.com", "www.apexaviationtx.com"):
            return hops, "unexpected host"
        try:
            response = client.open(Request(url, method="HEAD"), timeout=10)
        except HTTPError as exc:
            response = exc
        except (URLError, TimeoutError) as exc:
            return hops, str(exc)
        with response:
            hops.append({"url": url, "status": response.status})
            location = response.headers.get("Location")
            if response.status not in (301, 302, 303, 307, 308) or not location:
                return hops, None
            url = urljoin(url, location)
    return hops, "too many redirects"


def variants(canonical):
    path = urlsplit(canonical).path
    yield canonical
    yield canonical.rstrip("/") + ("/index.html" if path == "/" else ".html")
    if path in ("/private-pilot-acs-study-guide", "/apex-advantage", "/private-pilot-training",
                "/instrument-rating-training", "/programs"):
        for host in (origin, "https://www.apexaviationtx.com", "http://apexaviationtx.com"):
            for suffix in ("", ".html", "/"):
                yield host + path + suffix + "?ref=seo01"


if __name__ == "__main__":
    sitemap = Path(__file__).resolve().parents[1] / "site/sitemap.xml"
    failed = 0
    for node in ET.parse(sitemap).iterfind(".//{*}loc"):
        for requested in variants(node.text):
            expected = node.text + ("?ref=seo01" if "?" in requested else "")
            chain, error = trace(requested)
            ok = (not error and chain[-1] == {"url": expected, "status": 200}
                  and len(chain) <= 2 and all(step["status"] in (301, 308) for step in chain[:-1]))
            print(json.dumps(dict(requested=requested, expected=expected, hops=chain, error=error, ok=ok)), flush=True)
            failed += int(not ok)
            if error and not chain:
                raise SystemExit("Cannot reach origin. Stopping before remaining requests.")
            time.sleep(0.2)
    raise SystemExit(int(bool(failed)))
