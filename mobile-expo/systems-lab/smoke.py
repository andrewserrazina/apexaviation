"""Exercise the exact offline asset in Chromium using a loopback-only test server."""
import os
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/pitot.html'


def capture(page, name):
    if os.getenv('CAPTURE'):
        page.screenshot(path=root.parent.parent / 'docs/mob03b' / (name + '.png'))


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport=dict(width=375, height=667), has_touch=True, reduced_motion='reduce')
    page.set_default_timeout(10000)
    errors, requests, heaps = [], [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda request: requests.append(request.url))
    page.add_init_script("""
        window.events = []
        window.ReactNativeWebView = {postMessage: m => events.push(JSON.parse(m))}
        window.framesRun = 0
        const schedule = requestAnimationFrame.bind(window)
        window.requestAnimationFrame = cb => schedule(now => { framesRun++; cb(now) })
    """)
    cdp = page.context.new_cdp_session(page)
    for cycle in range(5):
        page.goto(url + '?review=1#diagnose')
        assert page.evaluate('events[0].type') == 'loaded'
        page.evaluate('labActive(true); labStart(3, false)')
        page.wait_for_function("events.some(e => e.type === 'ready')")
        assert page.locator('[role=tab]').all_text_contents() == ['Aircraft', 'Explore', 'Learn', 'Check']
        page.wait_for_function("document.querySelector('#part-select').options.length > 1")
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if not cycle:
            capture(page, 'aircraft')
        page.evaluate('labActive(false)')
        count = page.evaluate('framesRun')
        page.wait_for_timeout(180)
        assert page.evaluate('framesRun') == count
        page.evaluate('labActive(true)')
        page.wait_for_function('start => framesRun > start', arg=count)
        page.locator('#t-lab').tap()
        page.locator('[data-alt="500"]').tap()
        if not cycle:
            page.evaluate('window.scrollTo(0,0)')
            capture(page, 'explore')
        page.locator('#t-guided').tap()
        assert page.evaluate('events.at(-1).step') == 3
        page.evaluate('labActive(false)')
        state = page.locator('#r-act-alt').text_content()
        page.wait_for_timeout(160)
        assert page.locator('#r-act-alt').text_content() == state
        page.evaluate('labActive(true)')
        if not cycle:
            page.evaluate('window.scrollTo(0,0)')
            capture(page, 'learn')
        for _ in range(4):
            page.get_by_role('button', name='Next', exact=True).tap()
        assert page.evaluate('events.at(-1).step') == 7
        page.locator('#t-check').tap()
        for label in page.locator('.quiz__choice:first-of-type').all():
            label.tap()
        page.get_by_text('Check my answers', exact=True).tap()
        assert page.evaluate("events.filter(e => e.type === 'quiz' && e.results.length === 6).length") == 1
        if not cycle:
            page.evaluate('window.scrollTo(0,0)')
            capture(page, 'check')
        page.goto('about:blank')
        cdp.send('HeapProfiler.collectGarbage')
        heaps.append(cdp.send('Runtime.getHeapUsage')['usedSize'])
        print('cycle', cycle + 1, heaps[-1], flush=True)
    assert not errors, errors
    assert all(req.startswith(url) for req in requests), [req[:60] for req in requests if not req.startswith(url)]
    assert max(heaps[1:]) - min(heaps[1:]) < 2_000_000, heaps
    browser.close()
server.shutdown()
