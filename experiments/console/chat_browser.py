"""Run with Python Playwright after node build.mjs."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os,shutil,threading
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

root=os.environ.get('TEST_DIR','dist')
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=root))
threading.Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_port}/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    for w in [1360,390,320]:
        ctx=browser.new_context(viewport={'width':w,'height':840})
        p=ctx.new_page()
        p.set_default_timeout(2500)
        errors=[]
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.goto(url)
        def click(act):
            p.locator(f'[data-chat="{act}"]:visible').last.click()
        def rail():
            if w<=800:p.click('.expand')
        click('new')
        p.fill('#question','如何创建 Skill？')
        click('send')
        p.wait_for_selector('[data-chat=guide]')
        p.fill('#question','未发出的内容')
        click('new')
        assert not p.input_value('#question')
        if os.getenv('SCREEN'):p.screenshot(path=f'/tmp/convo{w}.png')
        p.fill('#question','如何接入飞书 MCP？')
        click('send')
        assert '文档权限' in p.inner_text('#feed')
        rail()
        p.click('.thread [aria-label="如何创建 Skill？"]')
        assert p.input_value('#question')=='未发出的内容'
        rail()
        click('history')
        p.fill('#findChat','未发出的内容')
        p.click('#matches [data-chat=select]')
        assert p.input_value('#question')=='未发出的内容'
        click('more')
        p.fill('input[name=title]','技能学习')
        p.click('#edit button.primary')
        p.reload()
        assert '技能学习' in p.inner_text('.bar')
        click('guide')
        rail()
        p.click('.library [data-chat=hide]')
        p.fill('#q','生成老君山攻略')
        p.press('#q','Enter')
        p.wait_for_selector('textarea[name=body]')
        p.click('#modal [data-act=close]')
        if w<=800:p.click('header [data-act=menu]')
        p.click('[data-act=chat]')
        click('new')
        p.fill('#question','停用旅行示例库')
        click('send')
        click('apply')
        p.click('#edit button.primary')
        assert '已停用' in p.inner_text('#view')
        if w<=800:p.click('header [data-act=menu]')
        p.click('[data-act=chat]')
        click('new')
        click('prefs')
        p.select_option('select[name=model]','demo')
        p.check('input[name=default]')
        p.click('#edit button.primary')
        p.fill('#question','流式测试')
        click('send')
        p.wait_for_function("document.querySelector('#feed').innerText.includes('离线演示')")
        click('stop')
        p.wait_for_selector('text=已停止 · 未加入上下文')
        click('retry')
        click('new')
        assert '模拟流式' in p.inner_text('.writer')
        assert '离线演示' not in p.inner_text('#feed')
        rail()
        p.click('.thread [aria-label="流式测试"]')
        p.wait_for_selector('.bubble pre',timeout=5000)
        assert '模拟输出' in p.inner_text('#feed')
        assert not errors,errors
        print(w,'OK',flush=True)
        ctx.close()
    browser.close()
srv.shutdown()
