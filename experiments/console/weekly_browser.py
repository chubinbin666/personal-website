"""Two-device weekly workflow against the official MCP SDK and a fake model."""
import os,shutil,subprocess
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','../commands/mock-stream.fixture.mjs'],env=dict(PATH=os.environ['PATH'],LAB_MCP_DEMO='1',LAB_MODEL='test',LAB_MODEL_KEY='fixture',PORT='0'),
    stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
try:
    url=server.stdout.readline().strip()+'/console/'
    model=server.stderr.readline().strip().split()[-1]
    mcp=server.stderr.readline().strip().split()[-1]
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=shutil.which('chromium'))
        for w in [1360,390]:
            p=b.new_page(viewport={'width':w,'height':840})
            p.set_default_timeout(30000)
            errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto(url)
            def submit():p.click('#edit button.primary')
            def records():return p.evaluate("JSON.parse(localStorage.getItem('cbb-hub-local-v1')||'{}').records||[]")
            p.click('.bar [data-chat=new]')
            if w==1360:
                p.click('[data-chat=prefs]')
                p.select_option('select[name=model]','api:test')
                submit()
            p.click('[data-value="根据上周工作记录生成示例周报"]')
            p.click('#modal [data-act=close]')
            assert not records()
            p.fill('#question','根据上周工作记录生成示例周报')
            p.click('[data-chat=send]')
            p.fill('[name=code]',mcp)
            submit()
            p.wait_for_selector('[name=term]')
            assert 'search_work_logs' in p.inner_text('#modal')
            submit()
            raw=p.input_value('[name=material]')
            assert '移动端目录' in raw
            p.fill('[name=material]',raw.split('周五')[0])
            if w==1360:
                p.fill('[name=code]','invalid')
                submit()
                p.wait_for_selector('text=通用模型未配置或未授权')
                assert not records()
                p.fill('[name=code]',model)
            submit()
            body=p.input_value('[name=body]')
            assert ('模拟总结' if w==1360 else '本周记录') in body
            assert not records()
            if w==390:
                p.evaluate("localStorage.setItem('cbb-hub-local-v1','{}')")
                submit()
                p.wait_for_selector('text=配置已变更，请刷新后再发送')
                assert not records()
                p.evaluate("localStorage.removeItem('cbb-hub-local-v1')")
            p.fill('[name=title]','验收周报')
            submit()
            p.wait_for_selector('[data-chat=weeklyRecord]')
            assert len(records())==1 and records()[0]['title']=='验收周报'
            data=p.evaluate('JSON.stringify(localStorage)')
            assert mcp not in data and model not in data and '真实设备复核' not in data
            p.reload()
            p.click('[data-chat=weeklyRecord]')
            assert '验收周报' in p.inner_text('#modal')
            with p.expect_download() as download:p.click('#modal [data-act=md]')
            assert '验收周报' in download.value.path().read_text()
            assert not errors,errors
            print(w,'weekly OK',flush=True)
            p.close()
        b.close()
finally:
    server.terminate()
    server.wait()
