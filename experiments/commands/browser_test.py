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
            page.get_by_text('请重试或刷新核对保存结果',exact=False).wait_for()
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
            if width==1350:
                page.click('[data-version="0"]')
                page.click('#approve')
            page.frame_locator('iframe').get_by_text('老君山',exact=True).wait_for()
            page.locator('#import').set_input_files({
                'name':'invalid.json','mimeType':'application/json',
                'buffer':b'{"version":"1.1.0","entry":"https://example.org/"}'})
            page.get_by_text('原安装不变').wait_for()
            page.reload()
            page.get_by_text('旅行 1.0.0 · 仅展示').wait_for()
            page.frame_locator('iframe').get_by_text('老君山',exact=True).wait_for()
            page.click('[data-version="1"]')
            page.click('#approve')
            page.get_by_text('旅行 1.1.0 · 仅展示').wait_for()
            page.frames[-1].wait_for_url('**/travel/1.1.0/')
            page.frame_locator('iframe').get_by_text('行前清单').wait_for()
            page.click('#rollback')
            page.get_by_text('旅行 1.0.0 · 仅展示').wait_for()
            page.frames[-1].wait_for_url('**/travel/1.0.0/')
            page.click('#toggle')
            page.wait_for_selector('iframe',state='hidden')
            page.click('#toggle')
            page.click('#off')
            page.click('[data-q^="查询"]')
            page.get_by_text('请先授权旅行示例库').wait_for()
            page.click('#http')
            page.click('[data-q^="查询"]')
            page.get_by_text('出发前核对索道末班时间').wait_for(timeout=20000)
            page.get_by_text('管理 Skill').click()
            page.locator('#skillFile').set_input_files('skills/travel/SKILL.md')
            page.locator('#enableSkill').click()
            page.click('[data-q^="增加"]')
            page.wait_for_selector('#body', timeout=20000)
            assert '行前准备' in page.input_value('#body')
            assert '携带保暖衣物' in page.input_value('#body')
            page.click('#cancel')
            page.click('#off')
            page.locator('#skillFile').set_input_files('skills/notes/SKILL.md')
            page.locator('#enableSkill').click()
            page.click('[data-q^="笔记"]')
            page.wait_for_selector('#body')
            assert '本周记录' in page.input_value('#body')
            page.click('#cancel')
            page.locator('form input').fill('/飞书 测试')
            page.locator('form button').click()
            page.get_by_text('请先检查外部连接').wait_for()
            print(width,'OK')
            page.close()
        browser.close()
finally:
    server.terminate()
    server.wait()
