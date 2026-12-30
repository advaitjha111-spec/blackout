import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

Path("artifacts").mkdir(exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    tab = b.new_page(viewport={"width": 1440, "height": 920})
    tab.on("pageerror", lambda e: print(str(e)[:220]))
    tab.on(
        "console",
        lambda msg: print(msg.text[:190]) if msg.type in ["warning", "error"] else None,
    )
    tab.goto(sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8328")
    tab.wait_for_timeout(1300)
    for name, w, h in [("home", 1440, 920), ("mobile", 390, 844)]:
        tab.set_viewport_size({"width": w, "height": h})
        tab.wait_for_timeout(350)
        tab.screenshot(path="artifacts/" + name + ".png")
    tab.set_viewport_size({"width": 1366, "height": 900})
    tab.locator('nav a[href="#lab"]').click()
    tab.locator("#tourMode").click()
    tab.locator("#advance").wait_for(timeout=4500)
    for i in range(1, 11):
        tab.locator("#advance").click()
        tab.get_by_text(f"Step {i} of 10", exact=True).wait_for(timeout=4000)
        if i == 6:
            tab.screenshot(path="artifacts/lab.png")
    print(tab.locator(".nodes").inner_text())
    b.close()
