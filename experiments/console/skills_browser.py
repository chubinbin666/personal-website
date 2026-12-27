"""Local browser with an injected model. No upstream traffic."""
import os,shutil,subprocess,json
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','../commands/mock-stream.fixture.mjs'],env=dict(PATH=os.environ['PATH'],LAB_MODEL='test',LAB_MODEL_KEY='fixture',PORT='0'),stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
try:
    url=server.stdout.readline().strip()+'/console/'
    code=server.stderr.readline().strip().split()[-1]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        for width in [1360,390]:
            p=browser.new_page(viewport={'width':width,'height':840})
            p.set_default_timeout(5000)
            events=[]
            def accept(d):
                events.append(d.message)
                d.accept(code) if d.type=='prompt' else d.accept()
            p.on('dialog',accept)
            def sent(r):
                if r.url.endswith('/commands') and r.post_data_json.get('action')=='stream':
                    events.append(r.post_data_json['command'])
            p.on('request',sent)
            p.goto(url+'#workspace')
            def nav(key):
                if width<800:p.click('header [data-act=menu]')
                if p.locator('aside .manage:not([open])').count():p.click('aside .manage summary')
                p.click('aside [data-id='+key+']')
            nav('skills')
            package={'schema':'cbb-skills/1','skills':[{'name':'导入技能','source':'---\nname: imported\ndescription: 示例\n---\n只输出摘要'}]}
            with p.expect_file_chooser() as picker:
                p.click('article [data-act=import]')
            picker.value.set_files({'name':'sample.json','mimeType':'application/json','buffer':json.dumps(package).encode()})
            p.click('#edit button.primary')
            assert '已停用' in p.locator('#skillGrid section').filter(has_text='导入技能').inner_text()
            p.click('article [data-act=new]')
            p.fill('#edit [name=name]','摘要助手')
            p.click('[data-act=promptTemplate]')
            p.click('#edit button.primary')
            p.select_option('#kind',label='通用指令')
            p.fill('#filterSkills','摘要助手')
            assert p.locator('#skillGrid section').count()==1
            p.click('#skillGrid [data-act=edit]')
            p.fill('#edit [name=name]','短摘要')
            p.click('#edit button.primary')
            p.click('[data-act=versions]')
            p.click('#modal summary')
            p.click('[data-act=restoreSkill]')
            p.click('#edit button.primary')
            nav('agents')
            p.click('[data-act=edit][data-id=writer]')
            p.locator('fieldset label').filter(has_text='摘要助手').locator('input').check()
            p.click('#edit button.primary')
            if width<800:p.click('header [data-act=menu]')
            p.click('aside [data-act=chat]')
            p.click('.bar [data-chat=new]')
            p.click('[data-chat=prefs]')
            p.select_option('select[name=model]','api:test')
            p.click('#edit button.primary')
            p.click('[data-chat=agents]')
            p.click('[data-value="agents:writer"]')
            p.fill('#question','/摘要')
            p.locator('#pick button').filter(has_text='摘要助手').click()
            assert not p.input_value('#question')
            p.fill('#question','总结一下')
            p.click('[data-chat=send]')
            p.wait_for_selector('text=收到 1 条消息')
            assert '三条要点' in events[0] and '三条要点' in events[-1]
            p.click('[data-chat=skills]')
            p.click('[data-value="skills:*"]')
            p.fill('#question','整理每周进展')
            p.click('[data-chat=send]')
            p.wait_for_function("document.querySelectorAll('#feed .bubble .muted').length>=2 && !document.querySelector('[data-chat=stop]')")
            assert '三条要点' in events[-1] and '本周记录' in events[-1] and '行前准备' not in events[-1] and '只输出摘要' not in events[-1]
            assert '收到 3 条消息' not in p.inner_text('#feed')
            print(width,'skills OK',flush=True)
            p.close()
        browser.close()
finally:
    server.terminate()
    server.wait()
