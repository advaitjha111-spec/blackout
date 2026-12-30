"""Reproduce supply overlap, a missed receipt, offline reload and recovery on isolated desks."""

import json
import re
import sys
import time
from pathlib import Path

from field_test import BASE, click, give, qr
from playwright.sync_api import expect, sync_playwright


def trial(browser, index, folder):
    tabs = [browser.new_page(viewport={"width": 480, "height": 850}) for _ in range(3)]
    errors = []

    def capture(t, name, sel=None):
        if index != 0:
            return
        if sel:
            t.locator(sel).first.evaluate("el=>el.scrollIntoView({block:'center'})")
        t.wait_for_timeout(350)
        t.screenshot(path=folder / (name + ".png"))

    def compare(t):
        click(t, "#handover")
        expect(t.locator("#shiftCode")).to_have_text(
            re.compile(r"[A-F0-9]{4} [A-F0-9]{4} [A-F0-9]{4}")
        )
        code = t.locator("#shiftCode").inner_text()
        click(t, "#close")
        return code

    def request(site, n):
        click(a, "#new")
        for field, value in {
            "by": "Camp desk",
            "site": site,
            "item": "Blankets",
            "qty": str(n),
        }.items():
            a.fill("#" + field, value)
        click(a, "#request button")
        if site == "River Camp":
            capture(a, "request")
        return qr(a, "trial-" + site)

    def offer(t, name, n):
        click(t, "[data-act=offer]")
        t.fill("#by", name)
        t.fill("#qty", str(n))
        click(t, "#update button")
        return qr(t, "trial-" + name)

    a, b, c = tabs
    try:
        for t in tabs:
            t.set_default_timeout(10000)
            t.on("pageerror", lambda e: errors.append(str(e)))
            t.goto(BASE + "/#desk", timeout=90000)
            expect(t.locator("#readyText")).to_have_text("Offline ready", timeout=30000)
            t.click("#ready")
            expect(t.locator("#cacheState")).to_contain_text("3D saved", timeout=60000)
            t.click("#close")
            t.context.set_offline(True)
            t.reload()
            expect(t.locator("#readyText")).to_have_text("Offline mode")
        capture(a, "offline")
        river = request("River Camp", 200)
        give(b, river)
        give(c, river)
        local = offer(b, "Local team", 120)
        offer(c, "Warehouse", 150)
        capture(b, "team", ".numbers")
        capture(c, "warehouse", ".numbers")
        give(c, local)
        expect(c.locator(".warning")).to_contain_text("70 extra")
        extra = int(c.locator(".warning").inner_text().split()[0])
        capture(c, "overlap", ".warning")
        hill = request("Hill Camp", 100)
        give(c, hill)
        expect(c.locator(".alternative")).to_contain_text("Hill Camp could use 70")
        capture(c, "choice", ".alternative")
        click(c, "[data-act=move]")
        click(c, "#checkMove")
        capture(c, "move")
        click(c, "#transfer button")
        give(a, local)
        for i in range(3):
            with c.expect_download() as d:
                click(c, "#download")
            path = folder / ("update" + str(i) + ".png")
            d.value.save_as(path)
            give(a, path)
            if i < 2:
                click(c, "#forward")
        click(c, "#close")
        assert compare(a) == compare(c)
        row = a.locator(".supply").filter(has_text="Hill Camp")
        expect(row.locator(".numbers")).to_contain_text("70 promised")
        expect(
            a.locator(".supply").filter(has_text="River Camp").locator(".numbers")
        ).to_contain_text("200 promised")
        promised = int(row.locator(".numbers span").nth(1).inner_text().split()[0])
        capture(a, "split", ".numbers")
        row.locator("[data-act=received]").click()
        a.fill("#actual", "60")
        capture(a, "short")
        click(a, "#update button")
        receipt = qr(a, "trial-short")
        assert compare(a) != compare(c)
        for t, name in [(a, "newer"), (c, "older")]:
            click(t, "#handover")
            capture(t, name)
            click(t, "#close")
        for t in (a, c):
            t.reload()
        expect(row.locator(".numbers")).to_contain_text("40 open")
        gap = int(row.locator(".numbers span").first.inner_text().split()[0])
        give(c, receipt)
        before = compare(c)
        assert give(c, receipt) == "Already on this desk"
        assert before == compare(c)
        capture(c, "receipt", ".numbers")
        assert compare(a) == compare(c)
        for t in tabs:
            t.context.set_offline(False)
        start = time.monotonic()
        key = None
        for t in tabs:
            click(t, "#sync")
            if key is None:
                click(t, "#gen")
                key = t.input_value("#seed")
            else:
                t.fill("#seed", key)
            click(t, "#on")
            expect(t.locator("#conn")).to_contain_text("Synced", timeout=30000)
        for t in tabs:
            expect(t.locator(".loghead")).to_contain_text("8 records", timeout=25000)
        elapsed = round(time.monotonic() - start, 2)
        codes = [compare(t) for t in tabs]
        assert len(set(codes)) == 1
        for t, name in zip(tabs, ["camp", "local", "store"]):
            click(t, "#handover")
            capture(t, name)
            click(t, "#close")
        assert not errors, errors
        return {
            "run": index + 1,
            "desks": 3,
            "extra_detected": extra,
            "promises_redirected": promised,
            "hill_open": gap,
            "duplicate_added": 0,
            "records_each": int(
                re.search(r"(\d+) records", a.locator(".loghead").inner_text())[1]
            ),
            "matching_desks": codes.count(codes[0]),
            "connect_seconds": elapsed,
        }
    finally:
        for t in tabs:
            t.context.close()


if __name__ == "__main__":
    folder = Path("artifacts/proof")
    folder.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel="chrome" if sys.platform == "win32" else None
        )
        results = []
        for i in range(int(sys.argv[2]) if len(sys.argv) > 2 else 1):
            result = trial(browser, i, folder)
            print(result, flush=True)
            results.append(result)
            (folder / "results.json").write_text(
                json.dumps({"base": BASE, "runs": results}, indent=2)
            )
        browser.close()
