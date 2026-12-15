"""Browser smoke checks. Run from project root with an HTTP preview on port 8769."""

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8769/"
out = Path(sys.argv[2] if len(sys.argv) > 2 else "../work")
out.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(
        channel="chrome", headless=True, args=["--no-first-run"]
    )
    for width, height in [(1366, 768), (390, 844)]:
        page = browser.new_page(viewport={"width": width, "height": height})
        errors = []
        page.on("pageerror", lambda exc, log=errors: log.append(str(exc)))
        page.goto(base, wait_until="networkidle")
        page.set_default_timeout(4500)
        page.screenshot(path=out / f"home{width}.png")
        page.locator("#ideas button").first.click()
        assert "23,00,066.65" in page.locator(".amount").inner_text()
        page.screenshot(path=out / f"answer{width}.png")
        page.get_by_text("Source rows", exact=True).click()
        with page.expect_download() as info:
            page.get_by_text("Download CSV", exact=True).first.click()
        assert len(info.value.path().read_text().splitlines()) == 41
        page.keyboard.press("Escape")
        for query, amount in [
            ("And Swiggy?", "21,57,094.89"),
            ("Which vendors are overdue?", "18,60,082.70"),
            ("Which outlet did best last month?", "24,01,319.00"),
        ]:
            page.locator("#input").fill(query)
            page.locator("#send").click()
            assert amount in page.locator(".amount").last.inner_text()
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        assert not errors, errors
        print("Passed", width)
        page.close()
    browser.close()
