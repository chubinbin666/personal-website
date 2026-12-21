"""Offline UI checks. No requests leave the browser."""
from pathlib import Path
from playwright.sync_api import sync_playwright

html = (Path(__file__).resolve().parents[1]/'public/check/index.html').read_text()
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (320, 1440):
        page = browser.new_page(viewport={'width': width,'height':820})
        requests = []
        def respond(route):
            req = route.request
            requests.append(req.method)
            assert req.headers['apikey'].startswith('sb_publishable_')
            if len(requests) <= 2:
                route.fulfill(json={'external':{}} if '/auth/' in req.url else {'swagger':'2.0'})
            elif '/auth/' in req.url:
                route.fulfill(status=401)
            else:
                route.abort()
        page.route('**/*', respond)
        page.set_content(html)
        assert not requests
        for expected in (['可达','可达'],['401','连接失败']):
            page.click('button')
            page.wait_for_selector('button:enabled', timeout=12000)
            results = page.locator('output').all_text_contents()
            assert all(a in b for a,b in zip(expected,results)), results
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert requests == ['GET']*4
        page.close()
        print(width,'OK')
    browser.close()
