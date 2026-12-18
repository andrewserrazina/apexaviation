"""Offline Chromium checks. Run from the repository root with Python Playwright."""
from piston_engine_article import HOST, SITE, serve
from playwright.sync_api import sync_playwright
import shutil
from urllib.parse import urlsplit

PAGES = """
blog-how-many-simulator-hours-count-toward-instrument-rating
blog-when-to-go-around-pilot-landing-decisions
blog-general-aviation-airports-austin-texas
private-pilot-oral-exam-prep
blog-flying-austin-class-c-airspace-guide
apex-advantage
private-pilot-acs-study-guide
private-pilot-mock-oral-questions
checkride-prep
am-i-checkride-ready
weight-balance
30-days-before-checkride
blog-pitot-static-system-failures-airspeed-indicator
flight-training-taylor
instrument-rating-training
commercial-pilot-training
private-pilot-training
index
""".split()


def check(page, slug):
    page.goto(HOST + "/" + slug)
    assert page.locator("h1").count() == 1
    for width in [320, 375, 768, 1440]:
        page.set_viewport_size({"width": width, "height": 840})
        size = page.evaluate("document.documentElement.scrollWidth")
        assert size <= width, (slug, width, size)
    page.evaluate("document.addEventListener('click', e => e.preventDefault(), true)")
    for link in page.locator("a[data-study-link]").all():
        target = urlsplit(link.get_attribute("href"))
        assert 'utm_' not in target.query
        if not target.hostname:
            path = SITE / target.path.lstrip("/")
            if path.is_dir():
                path /= "index.html"
            elif not path.suffix:
                path = path.with_suffix(".html")
            assert path.is_file(), path
            if target.fragment:
                assert f'id="{target.fragment}"' in path.read_text()
        label = link.get_attribute("data-study-link")
        event = {"systems_lab": "systems_lab_cta_click", "app_store": "app_store_click"}.get(label, "study_resource_click")
        page.evaluate("dataLayer.length = 0")
        link.evaluate("a => a.click()")
        events = page.evaluate("dataLayer.filter(e => e[0] === 'event').map(e => [e[1], e[2]])")
        assert events == [[event, {"destination": label}]], (slug, events)
    if slug == "apex-advantage":
        page.evaluate("dataLayer.length = 0")
        page.locator('[data-apx-cta-location="hero_primary"]').click()
        assert page.evaluate("dataLayer.filter(e => e[1] === 'registration_started').length") == 1
    if slug == "checkride-prep":
        page.evaluate("dataLayer.length = 0")
        page.locator('[data-cp-cta][data-cp-location="hero"]').click()
        assert page.evaluate("dataLayer.filter(e => e[0] === 'event').map(e => e[1])") == [
            "checkride_prep_cta_click"
        ]
        assert page.locator("#product-preview").count() == 1
        page.locator('[data-cp-secondary-cta][data-cp-location="hero"]').click()
        assert page.evaluate("dataLayer.filter(e => e[1] === 'checkride_prep_secondary_cta_click').length") == 1


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium") or shutil.which("google-chrome"))
        page = browser.new_page()
        page.route("**/*", serve)
        page.set_default_timeout(5000)
        page.add_init_script("""window.supabase = {createClient: () => ({
          auth: {getSession: async () => ({data: {session: null}})},
          rpc: async () => ({data:null})
        })}""")
        for slug in PAGES:
            check(page, slug)
            print("Passed", slug)
        browser.close()
