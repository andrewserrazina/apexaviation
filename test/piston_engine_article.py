"""Run with Python Playwright from repo root. Set SITE_DIR to test a production package."""
import json
import os
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

SITE = Path(os.getenv("SITE_DIR", "site")).resolve()
# Localhost bypasses the lab session check. Intercept every request on a test host instead.
HOST = "https://article.test"
SLUG = "blog-aircraft-piston-engine-four-stroke-cycle"
PITOT = "blog-pitot-static-system-failures-airspeed-indicator"
URL = "https://apexaviationtx.com/" + SLUG


def serve(route):
    url = urlsplit(route.request.url)
    if url.hostname != "article.test" or route.request.method != "GET":
        return route.abort()
    path = SITE / url.path.lstrip("/")
    if path.is_dir():
        path /= "index.html"
    elif not path.suffix:
        path = path.with_suffix(".html")
    if not path.resolve().is_relative_to(SITE) or not path.is_file():
        return route.fulfill(status=404)
    route.fulfill(path=str(path))


def check_layout(page, width):
    page.set_viewport_size({"width": width, "height": 850})
    page.goto(HOST + "/blog")
    card = page.locator(f'#blogGrid a[href="{SLUG}"]')
    assert card.count() == 1
    page.locator('button[data-cat="pilot-tips"]').click()
    assert not card.is_visible()
    page.locator('button[data-cat="training"]').click()
    card.locator("img").scroll_into_view_if_needed()
    card.locator("img").evaluate("img => img.decode()")
    assert page.evaluate("document.documentElement.scrollWidth") <= width
    card.click()
    page.wait_for_url(HOST + "/" + SLUG)
    assert page.locator('link[rel=canonical]').get_attribute("href") == URL
    post, crumbs = [json.loads(s) for s in page.locator('script[type="application/ld+json"]').all_text_contents()]
    assert post["@type"] == "BlogPosting" and post["headline"] == page.locator("h1").text_content()
    assert post["url"] == crumbs["itemListElement"][-1]["item"] == URL
    for selector in ['property="og:image"', 'name="twitter:image"']:
        assert page.locator(f'meta[{selector}]').get_attribute("content") == post["image"]
    assert page.locator("article figure").count() == 4
    for figure in page.locator("article figure").all():
        img = figure.locator("img")
        img.scroll_into_view_if_needed()
        img.evaluate("img => img.decode()")
        assert img.get_attribute("alt") and img.evaluate(
            "i => i.naturalWidth == i.getAttribute('width') && i.naturalHeight == i.getAttribute('height')")
        caption = figure.locator("figcaption")
        assert caption.locator("a").count() == 2
        if "FAA" in caption.inner_text():
            assert caption.locator("a").first.get_attribute("href") == img.get_attribute("src")
        else:
            assert "CC BY-SA" in caption.inner_text()
    page.locator("summary").focus()
    page.keyboard.press("Enter")
    assert page.locator("details p").first.is_visible()
    assert page.evaluate("document.documentElement.scrollWidth") <= width
    page.keyboard.press("Space")
    assert not page.locator("details p").first.is_visible()


def check_routes(page):
    page.locator(f'article a[href="{PITOT}"]').click()
    assert page.locator('article a[href="/systems-lab/"]').count() == 1
    page.locator(f'article a[href="{SLUG}"]').click()
    for path, dest, clicks in [("systems-lab/o360-engine", "systems-lab-o360-engine", 1),
                               ("systems-lab/", "systems-lab", 0)]:
        page.goto(HOST + "/" + SLUG)
        page.evaluate("""document.addEventListener('click', () => {
          sessionStorage.events = dataLayer.filter(e => e[1] === 'engine_article_cta_click').length;
        }, {once: true})""")
        page.locator(f'article a[href="/{path}"]').click()
        page.wait_for_url(HOST + "/portal-login.html?dest=" + dest)
        assert page.evaluate("portalDestUrl()") == path
        assert page.evaluate("Number(sessionStorage.events)") == clicks


if __name__ == "__main__":
    assert [e.text for e in ET.parse(SITE / "sitemap.xml").iterfind(".//{*}loc")].count(URL) == 1
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium") or shutil.which("google-chrome"))
        page = browser.new_page()
        page.set_default_timeout(6000)
        page.route("**/*", serve)
        page.add_init_script("""window.supabase = {createClient: () => ({
            auth: {getSession: async () => ({data: {session: null}})}
        })}""")
        for width in [320, 375, 768, 1440]:
            check_layout(page, width)
            print("Card, figures, metadata and keyboard passed", width)
        check_routes(page)
        print("Related article, CTA events, signed-out redirects and login return paths passed")
        browser.close()
