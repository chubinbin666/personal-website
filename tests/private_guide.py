"""Run the real guide handler with synthetic Supabase responses on loopback."""
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

for file in Path('public').rglob('*'):
    if file.is_file():
        assert '愿望达成后的感恩话术'.encode() not in file.read_bytes(), file

def mock(route):
    req=route.request
    if req.url.startswith(url):
        return route.continue_()
    if '/logout' in req.url:
        return route.fulfill(status=204)
    if '/token?' in req.url:
        email=req.post_data_json['email']
        name=email.split('@')[0]
        return route.fulfill(json=dict(user=dict(id=name,email=email),access_token=name,
                                  refresh_token='fake',expires_in=3600,token_type='bearer'))
    route.abort()

def signin(page,name):
    page.fill('#email',name+'@example.invalid')
    page.fill('#password','dummy-only')
    page.click('#login button')

server=subprocess.Popen(['node','tests/private-guide.mjs','--fixture'],stdout=subprocess.PIPE,text=True)
try:
    print(server.stdout.readline().strip())
    url='http://127.0.0.1:'+str(int(server.stdout.readline()))+'/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        for width in [320,390,1440]:
            page=browser.new_page(viewport=dict(width=width,height=850))
            page.set_default_timeout(4000)
            page.route('**/*',mock)
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.goto(url+'life/yonghegong/#gate')
            page.wait_for_selector('#login')
            assert not page.locator('#map').count()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            signin(page,'other')
            page.get_by_text('当前账号无权',exact=False).wait_for()
            assert not page.locator('.hall').count()
            page.click('#logout')
            page.get_by_text('已退出登录。').wait_for()
            signin(page,'owner')
            page.wait_for_selector('#gate')
            assert page.locator('.hall').count()==20
            page.check('[data-visit=gate]')
            page.reload()
            page.wait_for_selector('#gate')
            assert page.is_checked('[data-visit=gate]')
            page.click('nav a[href="#goals"]')
            page.locator('.goal').first.click()
            assert page.locator('.hall:visible').count()==8
            page.locator('.filter').first.click()
            assert page.locator('.hall:visible').count()==20
            page.click('#logout')
            page.get_by_text('已退出登录。').wait_for()
            assert not page.locator('#map').count()
            signin(page,'owner')
            page.wait_for_selector('#map')
            page.evaluate("localStorage.setItem(expiryKey,Date.now()-1);checkOpenSession()")
            page.wait_for_selector('#login')
            assert not page.locator('#map').count() and not errors,errors
            page.close()
            print(width,'OK')
        browser.close()
finally:
    server.terminate()
    server.wait()
