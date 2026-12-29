"""Run with Python Playwright and a Chromium executable in an isolated context."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=sys.argv[1])
    for width in (390, 1280):
        tab = browser.new_page(viewport={"width": width, "height": 850})
        errors = []
        tab.on("pageerror", lambda err: errors.append(str(err)))
        tab.goto(Path(__file__).with_name("index.html").resolve().as_uri())
        def check(*values):
            summary = tab.inner_text("#balance")
            assert all(v in summary for v in values), summary
        check("鸡蛋 2个", "菠菜 0克")
        tab.click("#trymeal")
        tab.click("text=查看模拟菜单")
        for action in ("按缺口采购", "烹饪完成"):
            tab.locator("#pantry-ai").get_by_role("button", name=action).last.click()
            if action == "按缺口采购":
                assert tab.get_by_label("鸡蛋实际数量").input_value() == "1"
                tab.get_by_label("鸡蛋实际数量").fill("6")
                tab.get_by_label("菠菜实际数量").fill("350")
            tab.click("#batch .primary")
            if action == "按缺口采购":
                check("鸡蛋 8个", "菠菜 350克")
        tab.reload()
        check("鸡蛋 5个", "菠菜 150克", "盐 8克", "食用油 85毫升")
        tab.on("dialog", lambda dialog: dialog.accept())
        tab.click("#resettrial")
        tab.wait_for_function("document.querySelector('#balance').textContent.includes('鸡蛋 2个')")
        check("鸡蛋 2个", "菠菜 0克")
        assert not errors, errors
        print(width, "OK")
        tab.close()
    browser.close()
