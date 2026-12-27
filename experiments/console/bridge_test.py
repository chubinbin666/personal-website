"""Exercise the lab's authorized MCP connection through the management UI."""
import os,shutil,subprocess
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','../commands/server.mjs'],env={'PATH':os.environ['PATH'],'PORT':'0'},text=True,stdout=subprocess.PIPE)
try:
    url=server.stdout.readline().strip()
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=shutil.which('chromium'))
        p=b.new_page()
        p.set_default_timeout(5000)
        p.goto(url+'/ai/')
        p.click('#http')
        p.get_by_text('http · 已授权只读').wait_for()
        p.goto(url+'/console/')
        p.locator('.tile[data-id=tools]').click()
        p.locator('[data-act=test][data-id=catalog]').click()
        p.get_by_text('开始测试').click()
        p.get_by_text('携带保暖衣物').wait_for(timeout=20000)
        b.close()
        print('MCP bridge OK')
finally:
    server.terminate()
    server.wait()
