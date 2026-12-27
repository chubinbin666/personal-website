"""Real browser and bundled SDK with intercepted Supabase HTTP requests."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os,shutil,threading,subprocess,tempfile,json,time,uuid
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

remote=None
def intercept(route):
    global remote
    req=route.request
    headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, GET, PATCH, DELETE, OPTIONS',
             'Access-Control-Allow-Headers':req.headers.get('access-control-request-headers','*')}
    def respond(data,status=200):
        route.fulfill(status=status,headers=headers,json=data)
    if req.method=='OPTIONS':return respond({})
    if '/auth/v1/token' in req.url:
        return respond(dict(access_token='a.b.c',refresh_token='fixture',expires_in=3600,
            expires_at=int(time.time())+3600,token_type='bearer',user=dict(id='user-a',email='test@example.org')))
    assert '/rest/v1/workspace_sync' in req.url
    if req.method=='GET':return respond([remote] if remote else [])
    if req.method=='DELETE':
        assert remote['revision'] in req.url
        old=remote
        remote=None
        return respond([old])
    if req.method=='POST' and remote:return respond({'code':'23505','message':'duplicate'},409)
    if req.method=='PATCH' and remote['revision'] not in req.url:return respond([])
    remote=dict(payload=req.post_data_json['payload'],revision=str(uuid.uuid4()),updated_at='2026-01-01T00:00:00Z')
    return respond([remote])
with tempfile.TemporaryDirectory() as root, sync_playwright() as pw:
    subprocess.run(['node','build.mjs',root],env=dict(PATH=os.environ['PATH'],LAB_SYNC_URL='https://fixture.supabase.co',LAB_SYNC_PUBLIC_KEY='sb_publishable_fixture'),check=True)
    srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=root))
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{srv.server_port}/'
    b=pw.chromium.launch(executable_path=shutil.which('chromium'))
    errors=[]
    def click(p,key):
        if key in ('temp','space') and p.viewport_size['width']<800:p.click('.expand')
        p.click('[data-chat="'+key+'"]:visible')
    def op(p,key):p.click('[data-space="'+key+'"]')
    def login(p):
        click(p,'space')
        op(p,'login')
        p.fill('[name=email]','test@example.org')
        p.fill('[name=password]','fakepass')
        p.click('#edit button.primary')
        p.wait_for_selector('[data-space=push]')
    def page(w):
        p=b.new_page(viewport={'width':w,'height':840})
        p.set_default_timeout(5500)
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.on('dialog',lambda d:d.accept())
        p.route('https://fixture.supabase.co/**',intercept)
        p.goto(url)
        return p
    a=page(1360)
    click(a,'temp')
    a.fill('#question','private-draft')
    assert 'private-draft' not in a.evaluate('JSON.stringify(localStorage)')
    a.click('.bar [data-chat=endTemp]')
    click(a,'space')
    op(a,'edit')
    a.fill('[name=memory]','中文优先')
    a.click('#edit button.primary')
    op(a,'toggle')
    a.click('#modal [data-act=close]')
    login(a)
    op(a,'push')
    a.wait_for_selector('text=已上传')
    assert 'private-draft' not in remote['payload'] and 'fakepass' not in remote['payload']
    m=page(390)
    login(m)
    op(m,'pull')
    m.wait_for_event('load')
    login(m)
    assert '中文优先' in m.inner_text('#modal')
    op(m,'push')
    m.wait_for_selector('text=已上传')
    op(a,'push')
    a.wait_for_selector('text=另一设备已更新')
    op(m,'clear')
    m.wait_for_selector('text=云端副本已删除')
    assert remote is None and '中文优先' in m.inner_text('#modal')
    with m.expect_download() as dl:op(m,'backup')
    op(m,'remove')
    assert '中文优先' not in m.inner_text('#modal')
    with m.expect_file_chooser() as fc:op(m,'restore')
    with m.expect_navigation():
        fc.value.set_files(dl.value.path())
    click(m,'space')
    assert '中文优先' in m.inner_text('#modal')
    assert not errors,errors
    print('PASS temporary, memory, SDK push/pull and conflict')
    b.close()
    srv.shutdown()
