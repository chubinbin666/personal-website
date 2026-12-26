"""Optional local regression. Requires Playwright Python and Chromium."""
import os
import shutil
import subprocess
from playwright.sync_api import sync_playwright

server = subprocess.Popen(["node", "server.mjs"], stdout=subprocess.PIPE,
                          env={**os.environ, "PORT":"0"}, text=True)
try:
    url = server.stdout.readline().strip()
    with sync_playwright() as tool:
        browser = tool.chromium.launch(executable_path=shutil.which("chromium"))
        for width in [1350, 390]:
            page = browser.new_page(viewport={"width":width,"height":840})
            page.set_default_timeout(4000)
            page.goto(url+"/ai/")
            page.click('[data-q^="笔记"]')
            page.fill('#body','更新后的正文')
            assert page.is_disabled('#commit')
            page.click('#revise')
            page.wait_for_selector('#commit:enabled')
            page.reload()
            page.wait_for_selector('#body')
            assert page.input_value('#body')=='更新后的正文'
            page.click('#cancel')
            page.click('[data-q^="增加"]')
            # Let the server commit, then discard only the first HTTP reply.
            def lose_reply(route):
                route.fetch()
                route.abort()
            page.wait_for_selector('#commit:enabled')
            page.route('**/commands', lose_reply, times=1)
            page.click('#commit')
            page.get_by_text('未确认保存结果',exact=False).wait_for()
            assert page.is_visible('#body')
            if width == 1350:
                page.click('#commit')
            else:
                page.reload()
                page.wait_for_selector('#list button')
                assert '老君山' in page.inner_text('#result')
            page.wait_for_selector('#editor[hidden]',state='attached')
            page.reload()
            page.wait_for_selector('#list button')
            assert page.locator('#list button').count()==(1 if width==1350 else 2)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            print(width,'OK')
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait()
