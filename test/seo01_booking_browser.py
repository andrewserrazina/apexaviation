"""Isolated Chromium conversion checks. Run from repo root with Python Playwright."""
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright
from piston_engine_article import HOST, SITE, serve


def check_contract(purpose):
    # Successful checkout is evidence of signup ONLY for these two purposes.
    source = Path("portal/supabase/functions/create-checkout-session/index.ts").read_text()
    handler = source.split(f"if (purpose === '{purpose}') {{", 1)[1].split("\n    }", 1)[0]
    steps = ["if (existingProfile)", "409)", "auth.admin.createUser(",
             "if (createErr) return", "created.user.id", "stripe.checkout.sessions.create(",
             "return new Response(JSON.stringify({ url: session.url"]
    assert [handler.index(step) for step in steps] == sorted(handler.index(step) for step in steps)
    assert handler.count("return new Response(") == 1


def booking(page, prefix, slug, purpose):
    check_contract(purpose)
    page.goto(HOST + "/apex-advantage-" + slug)
    page.evaluate("""prefix => {
      window.calls = [];
      window.events = [];
      window.apexTrack = window.apexTrackStandard = (name, props) => events.push(name);
      window.apexGetUtm = () => ({utm_source:'test'});
      window.apexGetSignupTouch = () => ({source:'test'});
      apexSupabase.functions = {invoke: (fn, args) => new Promise((resolve, reject) => {
        calls.push([fn, args.body]);
        window.finish = resolve;
        window.fail = reject;
      })};
      window.openMoBookingFlow = window.openPiBookingFlow = () => {};
      window.moSelectedProduct = {id:'practice', name:'Practice', price_cents:12900};
      const field = suffix => document.getElementById(prefix + suffix);
      field('BookingFormWrap').hidden = false;
      window.submit = () => field('BookingForm').requestSubmit();
      field('GuestName').value = 'Test Student';
      field('GuestEmail').value = 'student@example.test';
      submit(); // no slot
      window[prefix + 'SelectedSlotId'] = 'slot';
      field('GuestEmail').value = 'invalid';
      submit();
      field('GuestEmail').value = 'student@example.test';
    }""", prefix)
    assert page.evaluate("[events, calls]") == [[], []]
    product = "mock_oral" if prefix == "mo" else "private_instruction"
    expected = []
    for count, outcome in enumerate(["failed", "network", "missing", "slot taken", "existing customer", "success"], 1):
        page.evaluate("submit(); submit()")
        expected.append(product + "_booking_started")
        assert page.evaluate("events") == expected
        calls = page.evaluate("calls")
        assert len(calls) == count
        fn, body = calls[-1]
        assert fn == "create-checkout-session" and body["purpose"] == purpose
        assert body["utm"]["utm_source"] == body["signup_touch"]["source"] == "test"
        if outcome == "network":
            page.evaluate("fail(new Error('offline'))")
        elif outcome == "missing":
            page.evaluate("finish({data:{}})")
        elif outcome == "success":
            # A hash-only redirect models abandonment with no payment or return.
            page.evaluate("finish({data:{url:'#checkout'}})")
            expected.append("registration_completed")
            if prefix == "mo":
                expected.append("mock_oral_checkout_started")
            expected.extend(["checkout_started", "InitiateCheckout"])
            page.evaluate("submit()")
            assert page.url.endswith("#checkout") and page.evaluate("calls.length") == count
        else:
            page.evaluate("message => finish({error:{message}})", outcome)
        assert page.evaluate("events") == expected, outcome
    print(slug, "validation, failures, existing account, retry, signup, checkout and abandonment passed")


def purchase(page, product):
    # Execute the actual signed-out return and member purchase callbacks in isolation.
    login = (SITE / "portal-login.html").read_text()
    login = login[login.index("    if (requestedView === 'signup-success')"):login.index("    // Carries a requested")]
    portal = (SITE / "portal-stable.js").read_text()
    portal = portal[portal.index("  var urlParams = new URLSearchParams"):portal.index("  if (urlParams.get('unlocked')")]
    page.goto(HOST + "/portal-login?view=signup-success&paid=1&product=" + product + "&session_id=test&amount_cents=99999")
    page.evaluate("""() => {
      localStorage.clear();
      window.events = [];
      window.apexTrack = (name, props) => events.push([name, props]);
      window.gtag = (_, name, props) => events.push([name, props]);
      window.fbq = window.gtag;
      window.requestedView = 'signup-success';
      window.showView = () => {};
      window.authReady = Promise.resolve();
      window.member = {id:'student'};
      window.paid = false;
      window.apexSupabase = {from: table => ({
        filters: {table},
        eq(k,v) { this.filters[k] = v; return this },
        select() {return this},
        maybeSingle() { window.filters = this.filters; return {data:paid ? {amount_cents:7350} : null} }
      })};
    }""")
    page.evaluate("() => {" + login + "}")
    assert page.evaluate("events") == []
    run = "async () => {" + portal + " await new Promise(r=>setTimeout(r,10)) }"
    page.evaluate(run)
    assert page.evaluate("events") == []
    assert page.evaluate("filters") == dict(table="invoices", student_id="student", status="paid",
                                             stripe_session_id="test", product=product)
    page.evaluate("paid = true")
    page.evaluate(run)
    page.evaluate("() => {" + login + "}")
    page.evaluate(run)
    events = page.evaluate("events")
    expected = ["purchase", "Purchase", "purchase_completed"]
    expected += (["mock_oral_purchase_completed", "mock_oral_booking_completed"]
                 if product == "mock_oral_v2" else ["private_instruction_booking_purchased"])
    assert [e[0] for e in events] == expected, events
    assert events[2][1]["price"] == 73.5 and events[2][1]["product"] == product
    print(product, "unconfirmed return, verified amount and replay passed")


def member_returns(page):
    source = (SITE / "portal-stable.js").read_text()
    block = source[source.index("  var urlParams = new URLSearchParams"):source.index("  if (urlParams.get('unlocked')")]
    for flag, product in [
        ("unlocked", "checkride_prep"), ("membership", "membership"),
        ("groundschoolpack", "ground_school_pack"), ("studypackunlocked", "study_pack"),
        ("registered", "ground_school_class"), ("mockoral", "mock_oral"),
        ("mockoralv2", "mock_oral_v2"), ("privateinstruction", "private_instruction"),
    ]:
        page.evaluate("""flag => {
          history.replaceState(null, '', '?' + flag + '=1&session_id=test&amount_cents=99999');
          localStorage.clear();
          window.events = [];
          window.toast = () => {};
          window.resolveCheckridePrepPitchExperimentTag = async () => null;
        }""", flag)
        for _ in range(2):
            page.evaluate("async () => {" + block + " await new Promise(r=>setTimeout(r,10)) }")
        purchases = page.evaluate("events.filter(e => e[0] === 'purchase_completed')")
        assert len(purchases) == 1 and purchases[0][1]["price"] == 73.5, (flag, purchases)
        assert purchases[0][1]["product"] == product
    print("All eight member return handlers verified charged amounts and suppressed replay")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium") or shutil.which("google-chrome"))
        page = browser.new_page()
        page.route("**/*", serve)
        page.add_init_script("""window.supabase = {createClient: () => ({
          auth: {getSession: async () => ({data: {session: null}})},
          from: () => ({select(){return this}, eq(){return this}, order:async()=>({data:[]})}),
          rpc: async () => ({data:null})
        })}""")
        booking(page, "pi", "private-instruction", "signup-and-book-private-instruction")
        booking(page, "mo", "mock-oral", "signup-and-book-mock-oral-v2")
        for product in ["private_instruction", "mock_oral_v2"]:
            purchase(page, product)
        member_returns(page)
        browser.close()
