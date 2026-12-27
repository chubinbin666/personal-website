"""No real model requests. Compare approved memory use with temporary chat."""
import os,subprocess,shutil
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','../commands/mock-stream.fixture.mjs'],
    env=dict(PATH=os.environ['PATH'],LAB_MODEL='test',LAB_MODEL_KEY='fixture',PORT='0'),
    stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
try:
    url=server.stdout.readline().strip()+'/console/'
    code=server.stderr.readline().strip().split()[-1]
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=shutil.which('chromium'))
        p=b.new_page()
        p.set_default_timeout(5000)
        requests=[]
        def capture(req):
            if req.url.endswith('/commands') and req.post_data_json['action']=='stream':
                requests.append(req.post_data_json)
        p.on('request',capture)
        p.on('dialog',lambda d:d.accept(code) if d.type=='prompt' else d.accept())
        p.goto(url)
        p.click('[data-chat=space]')
        p.click('[data-space=edit]')
        p.fill('[name=memory]','喜欢简明回答')
        p.click('#edit button.primary')
        p.click('[data-space=toggle]')
        p.click('#modal [data-act=close]')
        for text in ['普通测试','临时测试']:
            p.click('[data-chat=prefs]')
            p.select_option('select[name=model]','api:test')
            p.click('#edit button.primary')
            p.fill('#question',text)
            p.click('[data-chat=send]')
            p.wait_for_selector('text=收到 1 条消息')
            if text=='普通测试':p.click('[data-chat=temp]')
        assert '喜欢简明回答' in requests[0]['command']
        assert requests[1]['command']=='临时测试' and not requests[1]['history']
        p.click('.bar [data-chat=endTemp]')
        assert '临时测试' not in p.evaluate('JSON.stringify(localStorage)')
        print('PASS memory and temporary isolation')
        b.close()
finally:
    server.terminate()
    server.wait()
