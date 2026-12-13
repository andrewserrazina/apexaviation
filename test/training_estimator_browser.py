"""Run with Python Playwright and Chromium against site/ served on port 3000."""
from playwright.sync_api import sync_playwright

pages = {
    "pricing": ("private", "$17,625.00"),
    "private-pilot-training": ("private", "$17,625.00"),
    "instrument-rating-training": ("instrument", "$14,455.00"),
    "commercial-pilot-training": ("commercial", "$18,682.50"),
}

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path="/usr/bin/chromium")
    for width, height in [(1440, 900), (375, 812)]:
        page = browser.new_page(viewport=dict(width=width, height=height))
        page.set_default_timeout(6000)
        page.route("**/*", lambda route: route.continue_()
                   if route.request.url.startswith("http://127.0.0.1:3000/")
                   else route.abort())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        for slug, (course, price) in pages.items():
            page.goto(f"http://127.0.0.1:3000/{slug}.html#training-cost")
            panel = page.locator("#training-cost")
            select = panel.get_by_role("combobox")
            status = panel.get_by_role("status")
            assert select.input_value() == course
            assert status.inner_text().endswith(price)
            assert panel.evaluate("p => p.scrollWidth <= p.clientWidth && p.getBoundingClientRect().right <= innerWidth")
            if slug == "pricing":
                panel.screenshot(path=f"/tmp/estimate-{width}.png")
            select.focus()
            page.keyboard.press("Tab")
            assert page.locator(":focus").get_attribute("href").startswith("https://www.ecfr.gov/")
            page.keyboard.press("Tab")
            assert page.locator(":focus").get_attribute("name") == "dual"
            for field, value in zip(panel.locator("input").all(), ["1", "2", "0.25"]):
                field.fill(value)
            assert status.inner_text().endswith("$642.50")
            for invalid in ["", "-1", "1001", "0.001"]:
                field.fill(invalid)
                assert "Check" in status.inner_text() and "$" not in status.inner_text()
            panel.get_by_role("button").click()
            assert status.inner_text().endswith(price)
            select.select_option("instrument")
            assert status.inner_text().endswith("$14,455.00")
            panel.get_by_text("Join the waitlist", exact=True).click()
            page.wait_for_url("**/#waitlist")
            page.locator("#waitlist").wait_for(state="attached")
            assert all(error == "supabase is not defined" for error in errors), errors
            assert page.locator("#waitlist").count() == 1
            print(width, slug, "passed", errors[:2])
        page.close()
    browser.close()
