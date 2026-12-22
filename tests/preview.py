"""Run with Python Playwright and system Chromium, optionally against an HTTPS URL."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
import sys
from playwright.sync_api import sync_playwright

if len(sys.argv)>1:
    url = sys.argv[1]
else:
    handler = partial(SimpleHTTPRequestHandler, directory=str(Path(__file__).resolve().parents[1]/'public'))
    server = ThreadingHTTPServer(('127.0.0.1',0),handler)
    Thread(target=server.serve_forever,daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (320, 390, 1440):
        page = browser.new_page(viewport={'width':width,'height':850})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url, timeout=15000)
        assert page.locator(".feature").count()==2
        page.fill("input","雍和宫礼佛指南")
        with page.expect_popup() as guide:
            page.locator(".feature").click()
        guide.value.wait_for_selector('#login')
        assert not guide.value.locator('#map').count()
        guide.value.click('.workbench')
        guide.value.wait_for_selector('#featured')
        guide.value.close()
        page.fill("input","食谱")
        with page.expect_popup() as popup:
            page.locator(".food").click()
        recipe=popup.value
        recipe.set_default_timeout(4000)
        recipe.click("#demo")
        recipe.click("#recommend")
        assert recipe.locator("#results").inner_text().strip()
        assert recipe.evaluate("document.documentElement.scrollWidth<=innerWidth")
        recipe.close()
        page.fill("input","")
        page.screenshot(path=f"/tmp/home-{width}.png",full_page=True)
        assert page.locator('.card').count()==6
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.get_by_text('知识', exact=True).click()
        assert page.locator('.card').count()==2
        page.fill('input','sql')
        page.click('#grid button')
        page.fill('input','sql')
        page.click('.card')
        assert '查询' in page.inner_text('#body')
        page.keyboard.press('Escape')
        page.fill('input','专注')
        page.click('.card')
        page.click('#toggle')
        page.wait_for_function("document.querySelector('#clock').textContent==='24:59'",timeout=4000)
        page.click('#toggle')
        page.click('#reset')
        assert page.inner_text('#clock')=='25:00'
        page.click('form button')
        assert not errors, errors
        print(width,'OK')
        page.close()
    browser.close()
