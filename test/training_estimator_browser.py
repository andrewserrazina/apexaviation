"""Run with Python Playwright. Serve site/ on 3012 or set ESTIMATOR_URL."""
import os
import shutil
import unittest
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("ESTIMATOR_URL", "http://127.0.0.1:3012")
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

    def open_page(self, slug="pricing", width=1440):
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
        page.goto(f"{BASE}/{slug}.html#training-cost")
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
        self.assertFalse(self.field("scenario").is_visible())
        self.assertFalse(self.panel.locator(".tc-rule").is_visible())
        self.assertTrue(self.panel.locator(".tc-total").is_visible())
        self.field("program").focus()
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
        self.panel.locator("#tc-advanced > summary").click()
        self.field("scenario").select_option("personal")
        self.field("priorDual").fill("15")
        self.assertTrue(self.field("print").is_disabled())
        self.field("total").fill("25")
        self.panel.locator(".tc-review > summary").click()
        self.assertIn("Qualifying dual 5 h", self.summary.inner_text())
        self.field("weekly").fill("3")
        self.field("reserve").fill("10")
        self.panel.locator(".tc-expenses > summary").click()
        self.field("examiner").fill("500.25")
        self.assertIn("$19,887.75", self.summary.inner_text())
        self.assertIn("21 flying week", self.summary.inner_text())
        self.assertTrue(self.panel.evaluate("p => p.scrollWidth <= p.clientWidth"))
        self.field("reset").click()
        self.assertEqual(self.field("examiner").input_value(), "0")

    def test_program_scenarios(self):
        self.open_page()
        self.panel.locator("#tc-advanced > summary").click()
        for course, price in [("private", "$9,500.00"), ("instrument", "$10,200.00"), ("commercial", "$4,400.00")]:
            self.field("program").select_option(course)
            self.field("scenario").select_option("faa")
            self.assertIn(price, self.summary.inner_text())
        self.assertIn("10 specialty flight hours require a separate quote", self.summary.inner_text())
        self.panel.locator(".tc-expenses > summary").click()
        self.field("specialFee").fill("3200")
        self.assertIn("$7,600.00", self.summary.inner_text())
        self.field("program").select_option("instrument")
        self.field("plannedXC").fill("20")
        self.field("plannedInstrument").fill("40")
        self.panel.locator(".tc-review > summary").click()
        self.assertIn("30 h cross-country PIC", self.summary.inner_text())
        self.assertIn("$14,455.00", self.summary.inner_text())

    def test_release_polish(self):
        self.open_page()
        self.panel.locator("#tc-advanced > summary").click()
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
        self.panel.locator("#tc-advanced > summary").click()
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


for path in PAGES:
    for size in (1440, 375):
        setattr(Estimator, f"test_{path.replace('-', '_')}_{size}",
                lambda self, slug=path, width=size: self.check_route(slug, width))

if __name__ == "__main__":
    unittest.main(verbosity=2)
