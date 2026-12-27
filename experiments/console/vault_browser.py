"""Two independent clients with temporary encrypted profiles and a mock upstream."""
import os, secrets, shutil, subprocess, tempfile
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    server=subprocess.Popen(['node','../commands/mock-stream.fixture.mjs'],
        env=dict(PATH=os.environ['PATH'],HOME=tmp,PORT='0',LAB_VAULT_KEY=secrets.token_hex(32)),
        text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    try:
        url=server.stdout.readline().strip()+'/console/'
        code=server.stderr.readline().strip().split()[-1]
        b=pw.chromium.launch(executable_path=shutil.which('chromium'))
        secret=secrets.token_hex(18)
        def page(width):
            p=b.new_page(viewport={'width':width,'height':840})
            p.set_default_timeout(4000)
            p.on('dialog',lambda d:d.accept(code) if d.type=='prompt' else d.accept())
            p.goto(url)
            p.click('[data-chat=prefs]')
            p.click('#modal [data-value=models]')
            return p
        def save(p):
            p.fill('[name=accessCode]',code)
            p.click('#edit button.primary')
            p.wait_for_selector('#modal',state='hidden')
        a=page(1360)
        a.click('[data-op=saveProfile]')
        a.fill('[name=model]','test')
        a.fill('[name=secret]',secret)
        for k in ('input','output'):
            a.fill('[name='+k+']','1')
        save(a)
        a.click('[data-op=limit]')
        a.fill('[name=cap]','1')
        a.fill('[name=daily]','0.5')
        save(a)
        assert secret not in a.evaluate('JSON.stringify(localStorage)+document.body.innerHTML')
        phone=page(390)
        phone.click('[data-op=use]')
        phone.fill('#question','test')
        phone.click('[data-chat=send]')
        phone.wait_for_selector('text=收到 1 条消息')
        a.click('[data-op=refresh]')
        a.wait_for_selector('text=已用及预留 ¥0.000031')
        phone.fill('#question','/应用 查看家电清单')
        phone.click('[data-chat=send]')
        phone.wait_for_selector('text=本机应用 · 未调用模型')
        a.click('[data-op=probe]')
        a.fill('[name=accessCode]',code)
        a.click('#edit button.primary')
        a.wait_for_selector('text=已收到完整回复')
        a.click('#modal [data-act=close]')
        a.wait_for_selector('text=今日已用及预留 ¥0.000062')
        a.click('[data-op=removeProfile]')
        save(a)
        phone.fill('#question','test again')
        phone.click('[data-chat=send]')
        phone.wait_for_selector('text=模型未列入服务端许可清单')
        print('vault browser OK')
        b.close()
    finally:
        server.terminate()
        server.wait()
