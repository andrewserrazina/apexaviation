"""Run with Python Playwright. Serve site/ on 3012 or set ESTIMATOR_URL."""
import json
import os
import xml.etree.ElementTree as ET
import shutil
import unittest
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("ESTIMATOR_URL", "http://127.0.0.1:3012")
CALCULATOR = "flight-training-cost-calculator"
PAGES = {
    "pricing": ("private", "$17,625.00", "Private Pilot Training"),
    "private-pilot-training": ("private", "$17,625.00", "Private Pilot Training"),
    "instrument-rating-training": ("instrument", "$14,455.00", "Instrument Rating"),
    "commercial-pilot-training": ("commercial", "$16,132.50", "Commercial Pilot"),
}


class Estimator(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def open_page(self, slug="pricing", width=1440, query=""):
        self.page = page = self.browser.new_page(
            viewport={"width": width, "height": 812 if width == 375 else 900},
            permissions=["clipboard-read", "clipboard-write"], has_touch=width == 375)
        self.addCleanup(page.close)
        page.set_default_timeout(7000)
        page.add_locator_handler(page.locator("#exitPopup.active"), lambda: page.locator("#exitPopupClose").click())
        # Keep all third-party beacons and remote services offline.
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(BASE + "/") else r.abort())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        self.addCleanup(lambda: self.assertEqual([e for e in errors if e != "supabase is not defined"], []))
        page.goto(f"{BASE}/{slug}.html{query}#training-cost")
        self.panel = page.locator("#training-cost")
        self.field = lambda name: self.panel.locator("#tc-" + name)
        self.summary = self.panel.locator(".tc-summary")
        self.summary.wait_for()

    def check_route(self, slug, width):
        self.open_page(slug, width)
        course, price, interest = PAGES[slug]
        self.assertEqual(self.field("program").input_value(), course)
        self.assertEqual(self.field("scenario").input_value(), "apex")
        self.assertIn(price, self.summary.inner_text())
        self.assertTrue(self.panel.evaluate("""p => p.scrollWidth <= p.clientWidth &&
            p.getBoundingClientRect().right <= innerWidth"""))
        if os.getenv("CAPTURE") and slug == "pricing":
            self.panel.screenshot(path=f"docs/cro02/estimate-{width}.png")
        self.field("program").focus()
        self.page.keyboard.press("Tab")
        self.assertTrue(self.field("scenario").evaluate("e => e === document.activeElement"))
        self.page.keyboard.press("Tab")
        self.assertTrue(self.page.locator(":focus").get_attribute("href").startswith("https://www.ecfr.gov/"))
        self.page.keyboard.press("Tab")
        self.assertTrue(self.field("dual").evaluate("e => e === document.activeElement"))
        self.field("dual").fill("250.25")
        slider = self.panel.get_by_role("slider", name="Dual aircraft")
        self.assertEqual(slider.input_value(), "250.25")
        slider.press("ArrowLeft")
        self.assertEqual(self.field("dual").input_value(), "250.24")
        self.assertEqual(self.field("scenario").input_value(), "personal")
        if width == 375:
            slider.tap()
            self.assertEqual(self.field("dual").input_value(), slider.input_value())
        for invalid in ["", "-1", "1001", "0.001"]:
            self.field("ground").fill(invalid)
            self.assertNotIn("$", self.summary.inner_text())
            self.assertTrue(self.field("copy").is_disabled())
        self.field("reset").click()
        self.assertIn(price, self.summary.inner_text())
        self.assertEqual(self.field("scenario").input_value(), "apex")
        self.panel.get_by_text("Request My Personalized Training Plan").click()
        self.page.wait_for_url("**/#waitlist")
        self.assertEqual(self.page.locator("#wlInterest").input_value(), interest)
        self.assertIsNone(self.page.evaluate("sessionStorage.getItem('apex_training_interest')"))

    def test_personal_and_expenses(self):
        self.open_page(width=375)
        self.field("scenario").select_option("personal")
        self.field("priorDual").fill("15")
        self.assertTrue(self.field("print").is_disabled())
        self.field("total").fill("25")
        self.assertIn("Qualifying dual 5 h", self.summary.inner_text())
        self.field("weekly").fill("3")
        self.field("reserve").fill("10")
        self.panel.locator("summary").click()
        self.field("examiner").fill("500.25")
        self.assertIn("$19,887.75", self.summary.inner_text())
        self.assertIn("21 flying week", self.summary.inner_text())
        self.assertTrue(self.panel.evaluate("p => p.scrollWidth <= p.clientWidth"))
        self.field("reset").click()
        self.assertEqual(self.field("examiner").input_value(), "0")

    def test_program_scenarios(self):
        self.open_page()
        for course, price in [("private", "$9,500.00"), ("instrument", "$10,200.00"), ("commercial", "$4,400.00")]:
            self.field("program").select_option(course)
            self.field("scenario").select_option("faa")
            self.assertIn(price, self.summary.inner_text())
        self.assertIn("10 specialty hours await", self.summary.inner_text())
        self.panel.locator("summary").click()
        self.field("specialFee").fill("3200")
        self.assertIn("$7,600.00", self.summary.inner_text())
        self.field("program").select_option("instrument")
        self.field("plannedXC").fill("20")
        self.field("plannedInstrument").fill("40")
        self.assertIn("30 h cross-country PIC", self.summary.inner_text())
        self.assertIn("$14,455.00", self.summary.inner_text())

    def test_release_polish(self):
        self.open_page()
        for course, subpart, section in [("private", "E", "61.109"), ("instrument", "B", "61.65"), ("commercial", "F", "61.129")]:
            self.field("program").select_option(course)
            self.assertEqual(self.panel.locator(".tc-rule").get_attribute("href"),
                f"https://www.ecfr.gov/current/title-14/chapter-I/subchapter-D/part-61/subpart-{subpart}/section-{section}")
        self.field("program").select_option("private")
        self.field("weekly").fill("0.01")
        self.assertIn("more than two years", self.summary.inner_text())
        self.assertIn("$17,625.00", self.summary.inner_text())
        self.field("dual").fill("-0")
        self.field("rentalOnly").fill("-0")
        self.field("ground").fill("-0")
        self.assertNotIn("-$0.00", self.summary.inner_text())
        self.assertIn("$0.00", self.summary.inner_text())
        self.page.goto(f"{BASE}/private-pilot-training.html#budget")
        self.assertEqual(self.page.locator("#budget").count(), 1)
        self.assertEqual(self.page.locator("#training-cost").count(), 1)
        self.page.goto(f"{BASE}/blog-how-long-does-it-take-to-get-a-private-pilot-license-in-austin-texas.html")
        self.assertEqual(self.page.locator('a[href="private-pilot-training#training-cost"]').count(), 1)

    def test_analytics_and_exports(self):
        self.open_page()
        page = self.page
        page.wait_for_function("""() => Array.from(window.dataLayer || []).some(
            item => item[1] === 'training_estimator_viewed')""")
        page.evaluate("window.scrollTo(0, 0)")
        self.panel.scroll_into_view_if_needed()
        self.field("program").select_option("instrument")
        self.field("scenario").select_option("personal")
        slider = self.panel.get_by_role("slider", name="Dual aircraft")
        for _ in range(4):
            slider.press("ArrowRight")
        page.wait_for_timeout(650)
        self.field("copy").click()
        page.wait_for_function("document.querySelector('#tc-feedback').textContent.includes('copied')")
        self.assertIn("49.04 aircraft hours", page.evaluate("navigator.clipboard.readText()"))
        page.evaluate("window.print = () => window.printed = true")
        self.field("print").click()
        self.assertTrue(page.evaluate("window.printed"))
        page.emulate_media(media="print")
        self.assertTrue(self.summary.is_visible())
        self.assertFalse(self.field("dual").is_visible())
        page.emulate_media(media="screen")
        page.evaluate("document.querySelector('.tc-actions a').addEventListener('click', e => e.preventDefault())")
        self.panel.locator(".tc-actions a").click()
        events = page.evaluate("""Array.from(dataLayer).filter(item =>
            String(item[1]).startsWith('training_estimator_')).map(item => item[1])""")
        self.assertCountEqual(events, ["training_estimator_" + action for action in
            ("viewed", "program_selected", "preset_selected", "interaction", "copied", "printed", "plan_clicked")])


    def test_calculator_navigation(self):
        self.open_page("pricing", 375)
        page = self.page
        # Emulate Pages serving the static HTML at its clean URL.
        page.route(BASE + "/" + CALCULATOR, lambda route: route.fulfill(
            path="site/" + CALCULATOR + ".html", content_type="text/html"))
        page.locator("#hamburger").click()
        page.locator('#mobileMenu a[href="/flight-training-cost-calculator"]').click()
        page.wait_for_url(BASE + "/" + CALCULATOR)
        self.assertEqual(self.field("program").input_value(), "private")
        self.assertEqual(page.locator("#training-cost").count(), 1)
        for program in ["private", "instrument", "commercial"]:
            self.assertEqual(page.locator(f'.cost-programs a[href="?program={program}"]').count(), 1)
        page.set_viewport_size({"width": 1440, "height": 900})
        page.goto(BASE + "/")
        page.locator(".nav__dropdown-toggle").press("Enter")
        link = page.locator('.nav__dropdown-menu a[href="/flight-training-cost-calculator"]')
        link.press("Enter")
        page.wait_for_url(BASE + "/" + CALCULATOR)
        self.assertEqual(self.field("program").input_value(), "private")

    def test_calculator_parity_and_metadata(self):
        self.open_page(CALCULATOR)
        page = self.page
        canonical = "https://apexaviationtx.com/" + CALCULATOR
        urls = ET.parse("site/sitemap.xml").findall(".//{*}loc")
        self.assertEqual([u.text for u in urls].count(canonical), 1)
        for source, (course, _, _) in PAGES.items():
            page.goto(f"{BASE}/{source}.html?program=unexpected")
            self.assertEqual(self.field("program").input_value(), course)
            expected = self.summary.inner_text()
            link = page.locator(".tc-link a").get_attribute("href")
            query = "" if source == "pricing" else "?program=" + course
            self.assertEqual(link, "/" + CALCULATOR + query)
            page.goto(f"{BASE}/{CALCULATOR}.html{query}")
            self.assertEqual(self.field("program").input_value(), course)
            self.assertEqual(self.summary.inner_text(), expected)
            self.assertEqual(page.locator('link[rel=canonical]').get_attribute("href"), canonical)
            self.assertEqual(page.locator('meta[property="og:url"]').get_attribute("content"), canonical)
            crumbs = json.loads(page.locator('script[type="application/ld+json"]').text_content())
            self.assertEqual(crumbs["itemListElement"][-1]["item"], canonical)
            self.assertEqual(page.locator("h1").count(), 1)
            self.assertEqual(page.locator('meta[name=robots][content*="noindex"]').count(), 0)
        self.assertIn("10 specialty hours", self.panel.locator(".tc-live").inner_text())
        self.panel.locator(".tc-controls summary").click()
        self.field("specialFee").fill("3200")
        self.assertIn("$19,332.50", self.summary.inner_text())
        self.assertNotIn("separate quote", self.panel.locator(".tc-live").inner_text())
        self.field("specialHours").fill("56")
        self.assertTrue(self.field("copy").is_disabled())
        self.assertNotIn("$", self.panel.locator(".tc-live").inner_text())
        for invalid in ["constructor", "__proto__", "unknown", ""]:
            page.goto(f"{BASE}/{CALCULATOR}.html?program={invalid}")
            self.assertEqual(self.field("program").input_value(), "private")

    def test_calculator_mobile_and_keyboard(self):
        self.open_page(CALCULATOR, 375)
        page = self.page
        for width in [320, 375, 768, 940, 1440]:
            page.set_viewport_size({"width": width, "height": 812})
            page.goto(f"{BASE}/{CALCULATOR}.html")
            self.assertLess(self.field("program").bounding_box()["y"], 812)
            self.assertLess(self.panel.locator(".tc-live").bounding_box()["y"], 812)
            self.field("program").select_option("commercial")
            self.field("scenario").select_option("personal")
            self.panel.locator(".tc-controls summary").click()
            self.assertTrue(self.panel.evaluate("e => e.scrollWidth <= e.clientWidth"))
        self.field("program").focus()
        for selector in ["#tc-scenario", ".tc-quote a", ".tc-assumptions summary"]:
            page.keyboard.press("Tab")
            self.assertTrue(page.locator(selector).evaluate("e => e === document.activeElement"))
        page.keyboard.press("Enter")
        self.assertTrue(self.panel.locator(".tc-rule").is_visible())
        page.keyboard.press("Tab")
        page.keyboard.press("Tab")
        self.assertTrue(self.field("dual").evaluate("e => e === document.activeElement"))
        page.emulate_media(media="print")
        self.assertTrue(self.summary.is_visible())
        self.assertFalse(self.field("dual").is_visible())

    def test_time_building_links_and_attribution(self):
        self.open_page(CALCULATOR)
        page = self.page
        slug = "flight-time-building-austin"
        url = "https://apexaviationtx.com/" + slug
        self.assertEqual([e.text for e in ET.parse("site/sitemap.xml").iterfind(".//{*}loc")].count(url), 1)
        for course in ["instrument-rating", "commercial-pilot"]:
            card = page.locator(".cost-programs article").filter(has=page.locator(f'a[href="/blog-{course}-cost-austin"]'))
            self.assertEqual(card.locator(f'a[href="/{slug}"]').count(), 1)
        page.route(BASE + "/" + slug, lambda r: r.fulfill(path=f"site/{slug}.html", content_type="text/html"))
        for course in ["instrument-rating", "commercial-pilot"]:
            page.goto(f"{BASE}/blog-{course}-cost-austin.html")
            article = page.locator("article")
            for phrase in ["$92.50", "$1,850", "not yet bookable", "§61.113(c)"]:
                self.assertIn(phrase, article.inner_text())
            page.evaluate("""document.addEventListener('click', () => {
                sessionStorage.eventsBeforeNavigation = JSON.stringify(
                    Array.from(dataLayer).filter(e => e[0] === 'event').map(e => e[1]));
            }, {once:true})""")
            article.locator(f'a[href="/{slug}"]').focus()
            page.keyboard.press("Enter")
            page.wait_for_url(BASE + "/" + slug)
            self.assertEqual(page.evaluate("JSON.parse(sessionStorage.eventsBeforeNavigation)"), ["landing_page_viewed"])
            self.assertEqual(page.locator('link[rel="canonical"]').get_attribute("href"), url)
            section = page.locator("#shared-rental")
            for dest in [CALCULATOR, "blog-commercial-pilot-cost-austin", "blog-instrument-rating-cost-austin"]:
                self.assertEqual(section.locator(f'a[href="/{dest}"]').count(), 1)
            self.assertIn("$92.50", section.inner_text())
            self.assertIn("Not yet bookable", section.inner_text())
            self.assertTrue(page.locator('main a[href="/#waitlist"]').first.is_visible())
            for width in [320, 375, 768, 1440]:
                page.set_viewport_size({"width": width, "height": 812})
                self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), width)

    def test_private_cost_guide(self):
        self.check_cost_guide("private-pilot")

    def test_instrument_cost_guide(self):
        self.check_cost_guide("instrument-rating")

    def test_commercial_cost_guide(self):
        self.check_cost_guide("commercial-pilot")

    def check_cost_guide(self, course):
        self.open_page()
        page = self.page
        slug = f"blog-{course}-cost-austin"
        program, price, interest = PAGES[course + "-training"]
        url = "https://apexaviationtx.com/" + slug
        page.evaluate("localStorage.clear()")
        page.goto(f"{BASE}/{slug}.html?utm_source=guide-test")
        self.assertEqual(page.locator('link[rel="canonical"]').get_attribute("href"), url)
        self.assertEqual(page.locator('meta[property="og:url"]').get_attribute("content"), url)
        schemas = [json.loads(s) for s in page.locator('script[type="application/ld+json"]').all_text_contents()]
        article, crumbs = schemas
        self.assertEqual(article["@type"], "BlogPosting")
        self.assertEqual(article["headline"], page.locator("h1").inner_text())
        self.assertEqual(article["datePublished"], page.locator("time").get_attribute("datetime"))
        self.assertEqual(crumbs["@type"], "BreadcrumbList")
        self.assertEqual(crumbs["itemListElement"][-1]["item"], url)
        for selector in ['property="og:image"', 'name="twitter:image"']:
            self.assertEqual(page.locator(f'meta[{selector}]').get_attribute("content"), article["image"])
        self.assertTrue(Path("site", article["image"].split(".com/")[1]).is_file())
        self.assertEqual([e.text for e in ET.parse("site/sitemap.xml").iterfind(".//{*}loc")].count(url), 1)
        for source in ["blog", CALCULATOR, course + "-training"]:
            self.assertIn(slug + '"', Path(f"site/{source}.html").read_text())
        self.assertEqual(page.locator("article img").count(), 2)
        self.assertNotIn("[FIGURE:", page.locator("article").inner_text())
        for other in {"private-pilot", "instrument-rating", "commercial-pilot"} - {course}:
            self.assertEqual(page.locator(f'article a[href="/blog-{other}-cost-austin"]').count(), 1)
            self.assertIn(slug + '"', Path(f"site/blog-{other}-cost-austin.html").read_text())
        for width in [320, 375, 768, 1440]:
            page.set_viewport_size({"width": width, "height": 812})
            for image in page.locator("article img").all():
                image.scroll_into_view_if_needed()
                image.evaluate("img => img.decode()")
            self.assertLessEqual(page.evaluate("document.documentElement.scrollWidth"), width)
            self.assertEqual(page.locator("article table").count(), 3)
            for region in page.locator("article [role=region]").all():
                region.focus()
                self.assertTrue(region.evaluate("el => el === document.activeElement"))
                if region.evaluate("el => el.scrollWidth > el.clientWidth"):
                    page.keyboard.press("ArrowRight")
                    page.wait_for_function("el => el.scrollLeft > 0", arg=region.element_handle())
        calculator = f"{BASE}/{CALCULATOR}?program={program}"
        page.route(calculator, lambda r: r.fulfill(path=f"site/{CALCULATOR}.html", content_type="text/html"))
        self.assertEqual(page.locator(f'article a[href="/{CALCULATOR}?program={program}"]').count(), 3)
        for target in ["calculator", "waitlist"]:
            if target == "waitlist":
                page.goto(f"{BASE}/{slug}.html")
            page.evaluate("""document.addEventListener('click', () => {
              sessionStorage.guideEvents = JSON.stringify(Array.from(dataLayer)
                .filter(x => x[0] === 'event').map(x => [x[1], x[2].destination, x[2].program]));
            }, {once:true})""")
            link = page.locator("article a.btn" if target == "calculator" else 'article a[href="/#waitlist"]')
            link.focus()
            page.keyboard.press("Enter")
            if target == "calculator":
                page.wait_for_url(calculator)
                self.assertEqual(self.field("program").input_value(), program)
                self.assertIn(price, self.summary.inner_text())
                self.panel.locator(".tc-quote a").click()
            page.wait_for_url("**/#waitlist")
            self.assertEqual(page.evaluate("JSON.parse(sessionStorage.guideEvents)"),
                             [["landing_page_viewed", None, None], [f"{program}_cost_article_cta_click", target, program]])
            self.assertEqual(page.evaluate("localStorage.apex_utm_source"), "guide-test")
            self.assertEqual(page.locator("#wlInterest").input_value(), interest)
            self.assertEqual(page.locator('#waitlist input[name="sourceLabel"]').count(), int(target == "calculator"))
        self.assertEqual(self.submit_mock_lead()["services"], [interest])

    def test_calculator_attribution(self):
        self.open_page(CALCULATOR, 375, "?program=instrument&utm_source=budget-test")
        page = self.page
        events = []
        page.expose_function("captureEvents", lambda names: events.extend(names))
        page.evaluate("""() => document.querySelector('.tc-quote a').addEventListener('click', () =>
            window.captureEvents(Array.from(dataLayer).map(x => x[1]).filter(x =>
              String(x).startsWith('training_estimator_') || x === 'landing_page_viewed')))""")
        page.wait_for_function("Array.from(dataLayer).some(e => e[1] === 'training_estimator_viewed')")
        self.field("program").select_option("commercial")
        for value in ["52", "53", "54"]:
            self.field("dual").fill(value)
        page.wait_for_timeout(650)
        self.panel.locator(".tc-quote a").click()
        page.wait_for_url("**/#waitlist")
        self.assertCountEqual(events, ["landing_page_viewed", "training_estimator_viewed",
            "training_estimator_program_selected", "training_estimator_interaction", "training_estimator_plan_clicked"])
        self.assertEqual(page.evaluate("localStorage.apex_utm_source"), "budget-test")
        self.assertIn(CALCULATOR, page.evaluate("localStorage.apex_landing_page"))
        self.assertEqual(page.locator("#wlInterest").input_value(), "Commercial Pilot")
        lead = self.submit_mock_lead()
        self.assertEqual(lead["services"], ["Commercial Pilot"])
        self.assertEqual(lead["source"], "Website Waitlist (flight training cost calculator)")
        page.reload()
        self.assertEqual(page.locator('#waitlistForm [name=sourceLabel]').count(), 0)

    def submit_mock_lead(self):
        page = self.page
        leads = []
        def intercept(route):
            leads.append(route.request.post_data_json)
            route.fulfill(json={"ok": True}, headers={"Access-Control-Allow-Origin": "*"})
        page.route("**/functions/v1/capture-waitlist-lead", intercept)
        for field, value in [("FirstName", "Test"), ("LastName", "Pilot"), ("Email", "test@example.com")]:
            page.locator("#wl" + field).fill(value)
        page.locator('#waitlistForm button[type=submit]').click()
        page.locator("#waitlistSuccess.visible").wait_for()
        self.assertEqual(len(leads), 1)
        return leads[0]


for path in PAGES:
    for size in (1440, 375):
        setattr(Estimator, f"test_{path.replace('-', '_')}_{size}",
                lambda self, slug=path, width=size: self.check_route(slug, width))

if __name__ == "__main__":
    unittest.main(verbosity=2)
