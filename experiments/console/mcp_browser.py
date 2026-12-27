"""Official SDK + authenticated local HTTP fixture + real Chromium, no external account."""
import json,os,shutil,subprocess
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','../commands/server.mjs'],env=dict(PATH=os.environ['PATH'],LAB_MCP_DEMO='1',PORT='0'),
    stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
try:
    url=server.stdout.readline().strip()+'/console/'
    code=server.stderr.readline().strip().split()[-1]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        for w in [1360,390]:
            p=browser.new_page(viewport={'width':w,'height':840})
            p.set_default_timeout(28000)
            p.on('pageerror',lambda e:print(e,flush=True))
            p.goto(url+'#workspace')
            def nav(selector):
                if w<800:p.click('header [data-act=menu]')
                if p.locator('aside .manage:not([open])').count():p.click('aside .manage summary')
                p.click('aside '+selector)
            nav('[data-id=tools]')
            with p.expect_file_chooser() as fc:
                p.click('[data-act=import]')
            cfg={'mcpServers':{'演示 MCP':{'url':'https://demo.cbb.invalid/mcp','type':'http'}}}
            fc.value.set_files({'name':'demo.json','mimeType':'application/json','buffer':json.dumps(cfg).encode()})
            p.check('[name=allow]')
            p.check('[name=write]')
            p.click('#edit button.primary')
            card=p.locator('section.card').filter(has_text='演示 MCP')
            assert '已停用' in card.inner_text()
            card.locator('[data-act=toggle]').click()
            nav('[data-act=chat]')
            p.click('.bar [data-chat=new]')
            def choose(name):
                p.click('[data-chat=tools]')
                p.click('[data-chat=remote]')
                p.fill('[name=code]',code)
                p.click('#edit button.primary')
                p.wait_for_function("document.querySelector('[data-index]')||document.querySelector('#error')?.textContent")
                assert not p.inner_text('#error'),p.inner_text('#error')
                p.locator('#edit section').filter(has_text=name).locator('button').click()
            choose('lookup')
            p.fill('[name=payload]','老君山')
            p.click('#edit button.primary')
            p.wait_for_selector('text=票价与开放信息尚未核实')
            p.click('[data-chat=quoteTool]')
            assert '携带保暖衣物' in p.input_value('#question')
            p.fill('#question','')
            choose('add_reminder')
            p.fill('[name=payload]','带水')
            p.once('dialog',lambda d:d.dismiss())
            p.click('#edit button.primary')
            assert p.is_visible('[name=payload]')
            p.once('dialog',lambda d:d.accept())
            p.click('#edit button.primary')
            p.wait_for_selector('text=模拟提醒已确认')
            assert code not in p.evaluate('JSON.stringify(localStorage)')
            p.click('[data-chat=tools]')
            p.click('#pick [data-value=tools]')
            p.click('[data-act=mcpLog]')
            p.wait_for_selector('text=add_reminder · 成功')
            assert '带水' not in p.inner_text('#modal')
            print(w,'MCP OK',flush=True)
            p.close()
        browser.close()
finally:
    server.terminate()
    server.wait()
