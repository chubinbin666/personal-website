"""Offline integration checks against the V2.1 handoff and a loopback server."""
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from threading import Thread
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
base = root / 'imports/yonghegong'
manifest = json.loads((base / 'manifest.json').read_text())
raw = (base / 'source' / manifest['source_file']).read_bytes()
assert len(raw) == manifest['bytes'] and sha256(raw).hexdigest() == manifest['sha256']
entries = manifest['hall_entries']
# Exercise the protected document in an isolated fixture, never under public/.
import tempfile
import shutil
html = (root / 'server/guide-content.mjs').read_text().split('`')[1]
fixture = tempfile.TemporaryDirectory()
folder = Path(fixture.name) / 'life/yonghegong'
folder.mkdir(parents=True)
for name in ['guide.css', 'guide.js']:
    shutil.copy(root / 'public/life/yonghegong' / name, folder)
(folder / 'index.html').write_text(html.replace('</body>', '<script>initGuide()</script></body>'))
for pattern in [r'href="(#[^"]+)"', r'<p class="words">(.*?)</p>', r'<h3>(.*?)</h3>']:
    assert re.findall(pattern, raw.decode().split("<body>")[1]) == re.findall(pattern, html)
links = re.findall('href="(https://[^"]+)"', raw.decode())
assert all(html.count(link) == links.count(link) for link in set(links))
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=fixture.name))
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/life/yonghegong/'

def click(link):
    link.scroll_into_view_if_needed()
    link.click()

def verify_filter(page, index):
    label = page.locator('.filter').nth(index).inner_text()
    expected = [h['id'] for h in entries if not index or label in h['tags']]
    actual = page.locator('.hall:visible').evaluate_all('els=>els.map(x=>x.id)')
    assert actual == expected, (label, actual, expected)
    assert f'显示 {len(expected)} / 20' in page.inner_text('#halls .filterline span:visible')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width in (320, 390, 1440):
        page = browser.new_page(viewport={'width':width, 'height':844},
                                reduced_motion='reduce', has_touch=width < 700,
                                permissions=['clipboard-read','clipboard-write'])
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_default_timeout(3000)
        page.goto(url)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert page.evaluate('''() => {
          const ids = [...document.querySelectorAll('[id]')].map(x=>x.id);
          return new Set(ids).size===ids.length && [...document.links].every(a=>
            !a.hash || ids.includes(a.hash.slice(1)));
        }''')
        assert page.locator('.hall').count() == manifest['hall_count']
        assert page.locator('.step').count() == 6
        assert page.locator('nav a').evaluate_all('els=>els.map(a=>a.hash.slice(1))') == manifest['sections']
        assert '北京雍和宫' in page.get_by_text('高德地图',exact=False).get_attribute('href')
        for selector, count in [('nav a',6),('[data-map]',25),('.goal',10),('.filter',11)]:
            assert page.locator(selector).count() == count
            for i, link in enumerate(page.locator(selector).all()):
                target = link.get_attribute('href')
                click(link)
                assert page.url.endswith(target), (width, target, page.url)
                y = page.locator(target).bounding_box()['y']
                assert page.locator('nav').bounding_box()['height']-1 <= y < 844, (width, target, y)
                if selector in ('.goal','.filter'):
                    verify_filter(page, i + int(selector=='.goal'))
            if selector=='nav a':
                click(page.locator('.backtop'))
                assert page.evaluate('scrollY') == 0
        click(page.locator('.filter').first)
        for btn in page.locator('[data-copy],#copy-template').all():
            hall = btn.get_attribute('data-copy')
            expected = page.text_content('#'+hall+' .words' if hall else '#template-text').strip()
            click(btn)
            page.wait_for_function('expected=>navigator.clipboard.readText().then(t=>t===expected)',arg=expected)
        assert page.locator('[data-copy]').count()==20
        page.evaluate("Object.defineProperty(navigator,'clipboard',{value:undefined})")
        click(page.locator('#copy-template'))
        assert page.input_value('#copy-text') == page.text_content('#template-text').strip()
        page.click('#manual button')
        page.check('[data-visit=aux]')
        page.reload()
        assert page.locator('[data-map=aux].done').count()==2 and '1 / 20' in page.inner_text('#progress')
        page.uncheck('[data-visit=aux]')
        assert not page.locator('.done').count()
        page.check('[data-visit=main]')
        page.once('dialog',lambda d:d.dismiss())
        click(page.locator('#reset'))
        assert page.is_checked('[data-visit=main]')
        page.once('dialog',lambda d:d.accept())
        click(page.locator('#reset'))
        page.reload()
        assert not page.locator(':checked').count()
        for summary in page.locator('summary').all():
            click(summary)
            assert summary.evaluate('x=>x.parentNode.open')
            click(summary)
            assert not summary.evaluate('x=>x.parentNode.open')
        page.evaluate('window.print=()=>window.printCalled=true')
        click(page.locator('[onclick*="print"]'))
        assert page.evaluate('window.printCalled')
        page.emulate_media(media='print')
        assert page.locator('.hall:visible').count()==20
        page.emulate_media(media='screen')
        page.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})")
        page.goto(url+'?storage=blocked#gate')
        page.check('[data-visit=gate]')
        assert '未能保存' in page.inner_text('#storage-note') and '1 / 20' in page.inner_text('#progress')
        assert not errors, errors
        page.close()
        print(width,'OK')
    page=browser.new_page(java_script_enabled=False, reduced_motion='reduce')
    page.goto(url)
    click(page.locator('.goal').first)
    verify_filter(page,1)
    click(page.locator('[data-map=gate]'))
    assert page.url.endswith('#gate') and page.locator('#gate').is_visible()
    print('JS disabled OK')
    browser.close()
