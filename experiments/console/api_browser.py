"""Local browser + real lab server + injected offline upstream."""
import os, shutil, subprocess
from playwright.sync_api import sync_playwright

server = subprocess.Popen(['node','../commands/mock-stream.fixture.mjs'],
    env=dict(PATH=os.environ['PATH'],LAB_MODEL='test',LAB_MODEL_KEY='fixture',PORT='0'),
    stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
try:
    url=server.stdout.readline().strip()+'/console/'
    code=server.stderr.readline().strip().split()[-1]
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=shutil.which('chromium'))
        p=b.new_page()
        p.set_default_timeout(4000)
        p.on('dialog',lambda d:d.accept(code) if d.type=='prompt' else d.accept())
        p.goto(url)
        p.click('[data-chat=prefs]')
        p.select_option('select[name=model]','api:test')
        p.click('#edit button.primary')
        for n in [1,3]:
            p.fill('#question','测试')
            p.click('[data-chat=send]')
            p.wait_for_selector('text=收到 '+str(n)+' 条消息')
        assert '31 tokens' in p.inner_text('#feed')
        assert code not in p.evaluate('JSON.stringify(localStorage)')
        p.click('[data-chat=prefs]')
        p.click('#modal [data-value=models]')
        p.wait_for_selector('#liveModels [data-op=test]')
        assert '输入 22 / 输出 40' in p.inner_text('#liveModels')
        p.click('[data-op=test]')
        p.wait_for_selector('text=OpenAI · 列表读取成功')
        p.click('#modal [data-act=close]')
        p.click('[data-op=price]')
        p.fill('[name=alias]','测试模型')
        p.fill('[name=input]','1')
        p.fill('[name=output]','2')
        p.click('#edit button.primary')
        assert '¥0.000102' in p.inner_text('#liveModels')
        p.click('[data-op=use]')
        assert '测试模型' in p.inner_text('.writer')
        print('API OK')
        b.close()
finally:
    server.terminate()
    server.wait()
