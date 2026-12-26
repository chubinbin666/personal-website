"""Exercise bundled SDK and UI with intercepted Auth and PostgREST responses."""
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
import json

server = ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,
    directory=str(Path(__file__).resolve().parents[1]/'public')))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/notes/'
user={'id':'00000000-0000-4000-8000-000000000001','email':'test@example.invalid'}
def respond(route):
    req=route.request
    if req.url.startswith('http://127.0.0.1:'): return route.continue_()
    if '/token?' in req.url:
        return route.fulfill(json=dict(user=user,access_token='dummy',refresh_token='fake',expires_in=3600,token_type='bearer'))
    if '/logout' in req.url:
        return route.fulfill(status=204)
    if '/user' in req.url:
        return route.fulfill(json=user)
    if '/notes_members' in req.url:
        return route.fulfill(json=[{'user_id':user['id']}] if allowed else [])
    if '/rest/v1/note_versions' in req.url:
        return route.fulfill(json=[dict(title='旧版本',body='历史',updated_at='2026-01-01')])
    if '/rest/v1/note_files' in req.url:
        if req.method=='POST': assets.append(dict(req.post_data_json,id='12345678-1111-2222-3333-444444444444'))
        return route.fulfill(json=assets)
    if '/rest/v1/note_folders' in req.url:
        if req.method=='POST':
            item=dict(req.post_data_json,id='folder'+str(len(folders)+1))
            folders.append(item)
            return route.fulfill(json=[item])
        if req.method in ('PATCH','DELETE'):
            item=next(folder for folder in folders if 'id=eq.'+folder['id'] in req.url)
            if req.method=='PATCH':
                item.update(req.post_data_json)
            else:
                removed={item['id']}
                for folder in folders:
                    if folder['parent_id'] in removed: removed.add(folder['id'])
                folders[:]=[folder for folder in folders if folder['id'] not in removed]
                for note in rows:
                    if note.get('folder_id') in removed:
                        note.update(folder_id=None,revision=note['revision']+1)
            return route.fulfill(json=[item])
        return route.fulfill(json=folders)
    assert '/rest/v1/notes' in req.url
    assert req.headers['authorization']=='Bearer dummy'
    if req.method=='POST':
        items=req.post_data_json
        before=len(rows)
        for item in items if isinstance(items,list) else [items]:
            rows.append(dict(item,id=str(len(rows)+1),revision=1,updated_at='2026-01-01T10:00:00Z'))
        return route.fulfill(json=rows[before:])
    if req.method in ('PATCH','DELETE'):
        row=next((note for note in rows if 'id=eq.'+note['id'] in req.url),None)
        if not row or 'revision=eq.'+str(row['revision']) not in req.url:
            return route.fulfill(json=[])
        if req.method=='DELETE':
            rows.remove(row)
        else:
            row.update(req.post_data_json,revision=row['revision']+1)
        return route.fulfill(json=[row])
    route.fulfill(json=rows)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (320,1440):
        rows=[]
        assets=[]
        folders=[]
        errors=[]
        allowed=False
        page=browser.new_context(has_touch=width==320,is_mobile=width==320,viewport={'width':width,'height':850}).new_page()
        page.set_default_timeout(3500)
        page.on('pageerror',lambda error: (errors.append(str(error)),print(error)))
        def approve(name=None):
            if name: page.fill('#decision input',name)
            page.click('#decision .primary')
        def open_entry(selector):
            if width==320:
                page.tap(selector)
                assert not page.is_visible('#preview')
                page.tap(selector)
            else:
                page.click(selector)

        page.route('**/*',respond)
        page.goto(url)
        assert page.is_checked("#remember")
        for allowed in (False,True):
            page.uncheck("#remember")
            page.fill('#email',user['email'])
            page.fill('#password','dummy-password')
            page.click('#login button')
            if not allowed:
                page.get_by_text('此账号尚未获准',exact=False).wait_for()
                assert not page.is_visible('#desk')
                page.click('#logout')
        page.wait_for_selector('#desk')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.click('#appearance summary')
        page.click('#palette button:nth-child(2)')
        assert page.input_value('#tint')=='#d6eae1'
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.locator('#tint').evaluate("el=>{el.value='#112233';el.dispatchEvent(new Event('change'))}")
        page.click('#appearance summary')
        page.click("#add")
        assert page.evaluate("calculate([['A','B'],['3','=A2*2'],['4','=AVERAGE(A2:A3)'],['5','=SUM(A2:A4)']]).map(row=>row[1])")==['B','6','3.5','12']
        for key in ('mind','flow','org','timeline','gantt','mermaid','math','board','fold','columns'):
            page.evaluate("key=>studioDialog(key)",key)
            if key in ('mind','flow','org','timeline','gantt','mermaid'):
                image=page.locator("#choices .studio-graph")
                image.wait_for(timeout=7000)
                image.evaluate("img=>img.decode()")
                assert image.evaluate("img=>img.naturalWidth")
            elif key=='math':
                assert page.locator('#choices math').count()
            elif key=='board':
                assert page.locator('#choices canvas').count()
            page.click('#close-panel')
        with page.expect_download() as download:
            page.evaluate("exportBook([['列'],['3']],{widths:[140],merges:[]})")
        assert download.value.path().read_bytes()[:2]==b'PK'
        if width>720:
            page.click('.prose')
            session=page.context.new_cdp_session(page)
            session.send('Input.imeSetComposition',dict(text='shan',selectionStart=4,selectionEnd=4))
            assert page.evaluate('composing')
            session.send('Input.insertText',dict(text='山间'))
            assert not page.evaluate('composing')
            assert page.input_value('#body')=='山间',page.input_value('#body')
            page.keyboard.press('Control+a')
            page.keyboard.press('Control+b')
            assert page.input_value('#body')=='**山间**',page.input_value('#body')
            page.keyboard.press('Control+b')
            assert page.input_value('#body')=='山间',page.input_value('#body')
            page.keyboard.press('End')
            page.keyboard.press('Enter')
            page.locator('.prose').evaluate("""el=>{const d=new DataTransfer();d.setData('text/plain','## 会议\\n- 记录\\n<img src=x>');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,cancelable:true}))}""")
            assert page.input_value('#body')=='山间\n## 会议\n- 记录\n<img src=x>'
            assert not page.locator('.prose img').count()
        if width==320:
            page.tap('.prose')
            page.keyboard.insert_text('中文')
            page.keyboard.insert_text('／')
            page.tap('#slash button:has-text("代码块")')
            page.wait_for_selector('.code-grid textarea')
            page.tap('.document-block button:has-text("移除")')
            page.tap('#decision .primary')
            page.wait_for_selector('.document-block',state='detached')
            page.tap('[data-format=table]')
            page.tap('.document-block button:has-text("移除")')
            page.tap('#decision .primary')
            page.wait_for_selector('.document-block',state='detached')
        page.click('#source')
        page.fill('#body','Hello world')
        page.click('#source')
        page.locator('.prose > div').dblclick(position={'x':20,'y':12})
        page.wait_for_selector('#palette21')
        assert page.evaluate("""()=>{const a=getSelection().getRangeAt(0).getBoundingClientRect(),b=document.querySelector('#palette21').getBoundingClientRect();return b.bottom<=a.top||b.top>=a.bottom}""")
        page.click('[aria-label=关闭格式栏]')
        page.locator('.prose > div').dblclick(position={'x':20,'y':12})
        page.wait_for_selector('#palette21')
        page.click('#palette21 [data-style=red]')
        page.click('#brush')
        page.locator('.prose').evaluate("el=>{const n=el.firstChild.lastChild;getSelection().setBaseAndExtent(n,n.length-5,n,n.length)}")
        page.click('#brush')
        assert page.locator('.prose [data-style=red]').count()==2
        page.click('button:has-text("清格式")')
        assert page.locator('.prose [data-style=red]').count()==1
        page.locator('.prose').evaluate("el=>{const r=document.createRange();r.selectNodeContents(el.firstChild);getSelection().removeAllRanges();getSelection().addRange(r)}")
        page.click('button:has-text("清格式")')
        page.click('[aria-label=关闭格式栏]')
        page.click('#layout-btn')
        page.click('#choices button:has-text("引用")')
        assert page.input_value('#body')=='> Hello world'
        page.click('#source')
        page.fill('#body','选中文字')
        page.click('#source')
        page.locator('.prose').evaluate('el=>el.restore(0,2)')
        page.click('#palette21 [data-style=mark]')
        assert page.input_value('#body')=='<mark>选中</mark>文字'
        page.click('#undo')
        assert page.input_value('#body')=='选中文字'
        page.click('#redo')
        assert page.inner_text('.prose [data-style=mark]')=='选中'
        page.locator('.prose').evaluate('el=>el.restore(6,8)')
        page.click('#palette21 [data-style=sky]')
        assert page.input_value('#body')=='<sky>选中</sky>文字'
        page.click('#palette21 [data-style=purple]')
        page.get_by_text('取消高亮',exact=True).click()
        assert page.input_value('#body')=='<purple>选中</purple>文字'
        page.get_by_text('默认字色',exact=True).click()
        assert page.input_value('#body')=='选中文字'
        page.locator('.prose').evaluate('el=>el.restore(0,4)')
        page.click('#palette21 [data-style=mark]')
        page.locator('.prose').evaluate('el=>el.restore(7,9)')
        page.get_by_text('取消高亮',exact=True).click()
        assert page.input_value('#body')=='<mark>选</mark>中文<mark>字</mark>',page.input_value('#body')
        page.locator('.prose').evaluate('el=>el.restore(0,100)')
        page.get_by_text('取消高亮',exact=True).click()
        assert page.input_value('#body')=='选中文字'
        page.evaluate("document.getElementById('find').click()")
        page.fill('#choices input:first-child','文字')
        page.fill('#choices input:nth-child(2)','内容')
        page.click('#choices section button:last-child')
        page.click('#close-panel')
        assert page.input_value('#body').endswith('内容')
        page.click('#source')
        page.fill('#body','# 第一节\n'+'内容\n'*90+'## 第二节\n结尾')
        page.click('#source')
        page.click('#outline summary')
        page.get_by_role('button',name='第二节',exact=True).click()
        assert page.evaluate('scrollY>600')
        page.keyboard.press('End')
        page.keyboard.press('Enter')
        page.wait_for_timeout(180)
        assert page.evaluate('scrollY>600'),page.evaluate('scrollY')
        assert page.evaluate('document.querySelector("#note-head").getBoundingClientRect().top>=-1')
        page.click('#source')
        prefix='内容\n'*90
        page.fill('#body',prefix+'## 小标题\n\n- 第一项\n- 第二项')
        page.click('#source')
        page.evaluate("scrollTo(0,document.body.scrollHeight)")
        page.wait_for_timeout(180)
        y=page.evaluate('scrollY')
        page.locator('.prose').evaluate("""el=>{
          const rows=el.children;
          getSelection().setBaseAndExtent(rows[93].firstChild,2,rows[90].firstChild,1);
        }""")
        for key in ('black','mark','red'):
            (page.tap if width==320 else page.click)('#palette21 [data-style='+key+']')
        assert page.locator('.prose [data-style=red]').count()==3
        assert page.locator('.prose [data-style=mark]').count()==3
        page.get_by_text('取消高亮',exact=True).click()
        page.wait_for_timeout(180)
        assert abs(y-page.evaluate('scrollY'))<3
        assert not page.locator('.prose [data-style=mark]').count()
        assert page.locator('.prose [data-style=red]').count()==3
        page.get_by_text('默认字色',exact=True).click()
        page.wait_for_timeout(180)
        assert abs(y-page.evaluate('scrollY'))<3
        assert page.input_value('#body')==prefix+'## 小标题\n\n- 第一项\n- 第二项'
        page.fill('#title','第一篇')
        page.click('#source')
        page.fill('#body','# SQL\n<img src=x>\n练习')
        page.click('#source')
        assert page.inner_text('.prose [data-kind=h1]')=='SQL'
        page.locator('.prose').evaluate('(el)=>el.restore(18,20)')
        page.click('[data-format=bold]')
        assert page.inner_text('.prose b')=='练习'
        page.click('[data-format=list]')
        assert page.locator('.prose [data-kind=bullet]').count()==1
        page.locator('.prose').evaluate('(el)=>el.restore(100)')
        if width>720:
            page.click('#toggle-dir')
            assert not page.is_visible('#library')
            page.click('#toggle-dir')
        page.click('[data-format=code]')
        page.fill('.code-grid textarea','if (true) {')
        page.press('.code-grid textarea','Enter')
        assert page.input_value('.code-grid textarea').endswith('\n  ')
        page.click('.block-bar button:has-text("全屏")')
        page.wait_for_selector('.document-block.wide')
        page.press('.code-grid textarea','Escape')
        assert not page.locator('.document-block.wide').count()
        assert page.inner_text('.highlight21 .keyword')=='if'
        page.fill('.code-grid textarea','const n = 1;\nreturn n;')
        assert page.inner_text('.code-grid pre')=='1\n2'
        page.locator('.prose').last.press('/')
        assert not page.is_visible('#panel')
        page.fill('#slash input','表格')
        page.press('#slash input','Enter')
        page.fill('.sheet td input','样例')
        page.get_by_text('＋ 列',exact=True).click()
        assert page.locator('.sheet th').count()==3
        page.click('.sheet td input')
        page.locator('.sheet td input').first.evaluate(r'''el=>{
          const data=new DataTransfer();data.setData('text/plain','样例\t米饭\t鸡蛋\n次行\t面条\t青菜');
          el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true,bubbles:true}));
        }''')
        page.click('.sheet td:nth-child(2) input')
        page.select_option('[aria-label=表格操作]','向右合并')
        assert page.input_value('.sheet td[colspan="2"] input')=='米饭 鸡蛋'
        assert page.inner_text('#state')=='本机草稿'
        page.click('#mode')
        assert page.locator('#preview td[colspan="2"]').count()==1
        assert '<!--sj:' not in page.inner_text('#preview')
        assert page.locator('#preview strong').count()==1
        assert page.locator('#preview ul li').count()==1
        assert page.locator('#preview pre code').count()==1
        assert page.inner_text('#preview h1')=='SQL' and not page.locator('#preview img').count()
        page.click('#outline summary')
        page.get_by_role('button',name='SQL',exact=True).click()
        assert page.locator('#preview h1').evaluate('(el)=>el===document.activeElement')
        page.keyboard.press('Control+s')
        page.get_by_text('已保存到云端。').wait_for()
        page.reload()
        page.wait_for_selector('#desk')
        assert page.input_value('#title')=='第一篇'
        assert page.input_value('.sheet td input')=='样例'
        assert page.input_value('.sheet td[colspan="2"] input')=='米饭 鸡蛋'
        page.click('.entry',button='right')
        page.wait_for_selector('#choices button:has-text("复制笔记")')
        page.click('#close-panel')
        page.click('#batch')
        page.click('.entry')
        assert page.locator('.entry[data-checked=yes]').count()==1
        page.click('#batch')
        assert page.input_value('.code-grid textarea').endswith('return n;')
        assert page.input_value('#tint')=='#112233'
        page.click('#appearance summary')
        page.click('#palette button:first-child')
        image=page.locator('#palette .row').screenshot()
        page.set_input_files('#photo',dict(name='sample.png',mimeType='image/png',buffer=image))
        page.wait_for_selector('body.photo')
        page.reload()
        page.wait_for_selector('body.photo')
        page.click('#appearance summary')
        page.click('#erase')
        page.click('#finish-style')
        assert not page.locator('body.photo').count()
        assert page.evaluate('document.body.style.backgroundColor')==''
        page.fill('#search','unknown')
        assert '没有匹配' in page.inner_text('#list')
        page.fill('#search','sql')
        open_entry('#list button')
        if width==320:
            assert not page.is_visible('#search')
            session=page.context.new_cdp_session(page)
            for kind,x in [('touchStart',270),('touchMove',110),('touchEnd',0)]:
                session.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=[dict(x=x,y=280)] if x else []))
            page.wait_for_selector('#search')
            assert not page.evaluate('document.activeElement.id === "search"')
            assert page.input_value('#search')=='sql'
            open_entry('#list button')
            assert page.is_visible('#preview')
            page.click('#preview div')
        page.click('#source')
        page.fill('#body','更新')
        page.click('#save')
        page.get_by_text('已保存到云端。').wait_for()
        rows[0]['revision']+=1
        page.fill('#body','冲突')
        page.click('#save')
        page.get_by_text('记录已变更',exact=False).wait_for()
        assert page.input_value('#body')=='冲突'
        if width==320: page.click('#back')
        else: page.click('#reload')
        approve()
        if width==320: page.click('#reload')
        with page.expect_download() as download:
            page.click('#list-menu summary')
            page.click('#backup')
            approve()
        data=download.value.path().read_bytes()
        assert json.loads(data)==[dict(title='第一篇',body='更新')]
        page.fill('#search','')
        if width==320: open_entry('#folder-tree .entry')
        page.click('#note-menu summary')
        page.click('#remove')
        approve()
        page.get_by_text('已移入回收站。').wait_for()
        page.set_input_files('#file',dict(name='test.json',mimeType='application/json',buffer=data))
        approve()
        page.get_by_text('导入完成。').wait_for()
        assert page.input_value('#body')=='更新'
        for name in ('数据分析','SQL','排错记录'):
            page.click('#folder-create')
            approve(name)
            page.get_by_role('button',name=name,exact=True).wait_for()
        assert page.is_disabled('#folder-create')
        page.click('#appearance summary')
        page.check('#own')
        page.check('#night')
        page.select_option('#face','serif')
        for field,value in [('size',21),('leading',2),('fade',30),('blur',8)]:
            page.locator('#'+field).evaluate('(el,v)=>{el.value=v;el.dispatchEvent(new Event("change"))}',value)
        assert page.evaluate("getComputedStyle(document.querySelector('#body')).lineHeight")=='42px'
        assert page.evaluate("document.querySelector('#wall').style.filter")=='blur(8px)'
        page.click('#appearance summary')
        page.get_by_role('button',name='SQL',exact=True).click()
        assert not page.is_checked('#night')
        page.get_by_role('button',name='SQL',exact=True).click()
        page.get_by_role('button',name='排错记录',exact=True).click()
        assert page.is_checked('#night')
        assert page.input_value('#face')=='serif'
        page.click('#add')
        page.fill('#title','三级目录样例')
        page.click('#save')
        page.get_by_text('已保存到云端。').wait_for()
        assert rows[-1]['folder_id']==folders[-1]['id']
        page.locator('#folder-target').select_option(folders[1]['id'])
        page.click('#save')
        page.get_by_text('已保存到云端。').wait_for()
        assert rows[-1]['folder_id']==folders[1]['id']
        page.reload()
        page.locator('#folder-tree').get_by_role('button',name='SQL',exact=True).click()
        assert not page.get_by_text('三级目录样例',exact=True).is_visible()
        page.locator('#folder-tree').get_by_role('button',name='SQL',exact=True).click()
        assert page.locator('#folder-tree .entry',has_text='三级目录样例').count()==1
        page.get_by_role('button',name='数据分析',exact=True).click()
        assert page.locator('#list button').count()==0
        page.click('#folder-rename')
        approve('数据工作')
        page.get_by_role('button',name='数据工作',exact=True).wait_for()
        page.click('#folder-delete')
        approve()
        page.get_by_text('文件夹已删除，笔记保留在未分类。').wait_for()
        assert not folders and all(note.get('folder_id') is None for note in rows)
        assert page.locator('#folder-tree .entry').count()==2
        page.click('#trash')
        page.click('#choices button')
        page.get_by_text('已恢复。').wait_for()
        if width==320: page.click('#extras')
        page.click('#history-btn')
        page.click('#choices summary')
        page.click('#choices button')
        assert page.input_value('#body')=='历史'
        page.click('#save')
        page.get_by_text('已保存到云端。').wait_for()
        if width==320: page.click('#back')
        page.click('#add')
        page.fill('#title','周记')
        page.click('#source')
        page.fill('#body','# 山间周记\n- [ ] 整理旅行照片\n[[三级目录样例]] #旅行\n| 地点 | 日期 |\n| --- | --- |\n| 北京 | 周六 |\n')
        page.locator("#state",has_text="已保存").wait_for(timeout=6000)
        assert '#旅行' in rows[-1]['body']
        page.set_input_files('#attachment',dict(name='test.png',mimeType='image/png',buffer=image))
        from playwright.sync_api import expect
        import re
        expect(page.locator("#body")).to_have_value(re.compile("附件:"))
        page.click('#source')
        page.wait_for_selector('#blocks img')
        page.click('button:has-text("修图")')
        page.wait_for_selector('.photo-edit')
        old_width=page.evaluate("document.querySelector('.photo-edit').width")
        page.click('button:has-text("旋转")')
        assert page.evaluate("document.querySelector('.photo-edit').height")==old_width
        page.click('#close-panel')
        page.locator('[aria-label=图片宽度]').evaluate("el=>{el.value=65;el.dispatchEvent(new Event('input'))}")
        assert '|65]]' in page.input_value('#body')
        page.select_option('[aria-label=图片对齐]','center')
        page.fill('[aria-label=图片说明]','示例 | 北京')
        assert '|65|center|' in page.input_value('#body')
        page.click('#mode')
        page.wait_for_selector('#preview img')
        assert page.eval_on_selector('#preview img','el=>el.parentElement.style.width')=='65%'
        page.wait_for_selector('#preview [data-align=center] small')
        assert page.inner_text('#preview [data-align=center] small')=='示例 | 北京'
        page.click('#preview img')
        page.dblclick('.zoom-stage img')
        assert page.input_value('[aria-label=缩放图片]')=='200'
        page.click('#close-panel')
        assert page.locator('#preview table tr').count()==2
        page.check('#preview input')
        assert '[x]' in page.input_value('#body')
        page.click('#save')
        page.get_by_text('已保存到云端。').wait_for()
        page.click('#preview .reference')
        assert page.inner_text('#links')=='反链 1'
        if width==320: page.click('#extras')
        page.click('#links')
        page.click('#choices button')
        if width!=320: page.click('#mode')
        page.evaluate('window.scrollTo(0,0)')
        import os
        if os.getenv('NOTES_SCREENSHOTS'):
            page.screenshot(path=f'/workspace/shared/downloads/v2-{width}.png',full_page=True)
        page.click('#mode')
        page.click('#source')
        page.fill('#body','')
        page.press('#body','/')
        page.get_by_role('button',name='待办',exact=True).last.click()
        assert page.input_value('#body').startswith('- [ ]')
        page.fill('#body','恢复演练')
        page.route('**/rest/v1/notes?*',lambda route: route.abort())
        page.click('#save')
        page.get_by_text('保存失败 · 未保存').wait_for()
        page.unroute('**/rest/v1/notes?*')
        if width==320: page.click('#back')
        else: page.click('#add')
        approve()
        page.click('#drafts')
        page.locator('#choices button').filter(has_text=rows[-1]['title']).first.click()
        assert page.input_value('#body')=='恢复演练'
        page.click('#save')
        page.get_by_text('已保存到云端。').wait_for()
        if width==320: page.click("#back")
        page.click('#add')
        page.fill('#title','独立测试')
        page.click('#source')
        page.fill('#body','待加密正文')
        page.click('#source')
        if width==320: page.click('#extras')
        page.click('#protect')
        page.fill('#choices input:first-of-type','testing-note-28')
        page.fill('#choices input:last-of-type','testing-note-28')
        page.click('#choices button')
        page.wait_for_selector('#lock-notice')
        assert rows[-1]['body'].startswith('SJ-LOCK-1:') and '待加密正文' not in rows[-1]['body']
        assert not page.input_value('#body')
        page.click('#unlock')
        page.fill('#choices input','wrong-password')
        page.click('#choices button')
        page.get_by_text('密码不正确或正文损坏。').wait_for()
        page.fill('#choices input','testing-note-28')
        page.click('#choices button')
        assert page.input_value('#choices textarea')=='待加密正文'
        page.fill('#choices textarea','修改后')
        page.click('#choices button:has-text("加密保存")')
        page.wait_for_selector('#panel',state='hidden')
        assert page.evaluate("unseal(active.body,'testing-note-28')")=='修改后'
        if width==320: page.click('#back')
        page.click('#organize')
        page.click('#choices button:has-text("表格与看板")')
        page.select_option('[aria-label="进度 独立测试"]','已完成')
        page.click('#choices button:has-text("表格")')
        assert page.input_value('[aria-label="进度 独立测试"]')=='已完成'
        page.click('#close-panel')
        page.click('#organize')
        page.click('#choices button:has-text("备份与恢复")')
        page.click('#choices button:has-text("开启本机自动备份")')
        assert page.locator('#choices summary').count()==1
        page.click('#close-panel')
        page.click('#add')
        page.fill('#title','重连草稿')
        page.evaluate("Object.defineProperty(navigator,'onLine',{configurable:true,value:false})")
        page.click('.prose')
        page.keyboard.insert_text('离线测试')
        page.click('#save')
        page.get_by_text('离线草稿',exact=True).wait_for()
        page.evaluate("delete navigator.onLine;window.dispatchEvent(new Event('online'))")
        page.get_by_text('已保存到云端。').wait_for()
        assert rows[-1]['body']=='离线测试'
        page.click('.prose')
        page.keyboard.press('End')
        page.keyboard.insert_text('[[')
        page.wait_for_selector('#suggest button')
        page.click('#suggest button')
        assert '[[' in page.input_value('#body') and ']]' in page.input_value('#body')
        page.click('#save')
        page.get_by_text('已保存到云端。').wait_for()
        if width>720:
            page.click('#library-tools')
            page.click('#choices button:has-text("左右分屏")')
            page.click('#choices section button')
            page.fill('#side-note textarea','分屏修改')
            page.click('#side-note button:has-text("保存右栏")')
            page.wait_for_selector('#side-note span:has-text("已保存")')
            assert any(r['body']=='分屏修改' for r in rows)
            page.click('#side-note button:has-text("关闭分屏")')
        page.evaluate("Object.defineProperty(navigator,'onLine',{configurable:true,value:false})")
        page.click('#source')
        page.fill('#body','断网验收')
        page.click('#save')
        rows[-1].update(revision=rows[-1]['revision']+1,body='另一台设备修改')
        page.evaluate("delete navigator.onLine;window.dispatchEvent(new Event('online'))")
        page.get_by_text('保存失败 · 未保存').wait_for()
        assert rows[-1]['body']=='另一台设备修改'
        assert page.input_value('#body')=='断网验收'
        if width==320: page.click('#back')
        else: page.click('#add')
        approve()
        if width==320: page.click('#add')
        page.evaluate("Object.defineProperty(navigator,'onLine',{configurable:true,value:false})")
        page.fill('#title','离线新建后切换')
        page.click('#source')
        page.fill('#body','自动补交')
        if width==320: page.click('#back')
        else: page.click('#add')
        approve()
        page.wait_for_selector("#decision",state="detached")
        page.evaluate("delete navigator.onLine;window.dispatchEvent(new Event('online'))")
        for _ in range(50):
            if page.evaluate("notes.some(n=>n.body==='自动补交')"):break
            page.wait_for_timeout(50)
        if not page.evaluate("notes.some(n=>n.body==='自动补交')"):
            print(page.evaluate("({busy,saving,dirty,blocked,queue:queuedHere.size,online:navigator.onLine,msg:$('msg').textContent,drafts:Object.keys(localStorage).filter(k=>k.startsWith(draftPrefix())).map(k=>JSON.parse(localStorage[k]).pending)})"))
        assert page.evaluate("notes.some(n=>n.body==='自动补交')")
        assert len([r for r in rows if r["body"]=="自动补交"])==1
        assert not errors,errors
        page.click('#logout')
        page.get_by_text('已退出登录。').wait_for()
        page.reload()
        page.wait_for_selector('#login')
        assert not page.is_visible('#desk') and not page.input_value('#body') and not errors
        assert page.is_checked("#remember")
        page.fill("#email",user["email"])
        page.fill("#password","dummy-password")
        page.click("#login button")
        page.wait_for_selector("#desk")
        assert page.evaluate("localStorage.getItem(sessionKey) !== null")
        other=page.context.new_page()
        other.route('**/*',respond)
        other.goto(url)
        other.wait_for_selector('#desk',timeout=4000)
        page.set_input_files('#photo',dict(name='test.png',mimeType='image/png',buffer=image))
        page.wait_for_selector('body.photo')
        other.click('#logout')
        other.get_by_text('已退出登录。').wait_for()
        page.wait_for_selector('#login')
        assert page.evaluate("!localStorage.getItem(sessionKey) && !localStorage.getItem(expiryKey)")
        assert not page.locator('body.photo').count()
        assert page.is_hidden('#appearance')
        other.close()
        page.check("#remember")
        page.fill("#email",user["email"])
        page.fill("#password","dummy-password")
        page.click("#login button")
        page.wait_for_selector("#desk")
        until=page.evaluate("Number(localStorage.getItem(expiryKey))")
        assert 604790000 < until-page.evaluate("Date.now()") <= 604800000
        page.reload()
        page.wait_for_selector("#desk")
        assert until==page.evaluate("Number(localStorage.getItem(expiryKey))")
        page.evaluate("localStorage.setItem(expiryKey, Date.now()-1)")
        page.reload()
        page.wait_for_selector("#login")
        assert page.evaluate("localStorage.getItem(sessionKey)===null")
        page.close()
        print(width,'OK')
    browser.close()
