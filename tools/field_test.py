"""Exercise the real UI with three fresh storage partitions and no network during handoffs."""

import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://127.0.0.1:8328"
out = Path("artifacts")
out.mkdir(exist_ok=True)


def click(tab, sel):
    tab.locator(sel).first.click()


def shot(t, name):
    t.screenshot(path=out / (name + ".png"), full_page=True)


def qr(t, name):
    path = out / (name + ".png")
    with t.expect_download() as downloading:
        click(t, "#download")
    downloading.value.save_as(path)
    click(t, "#close")
    return path


def give(t, path):
    click(t, "#scan")
    t.locator("#image").set_input_files(path)
    t.locator("#accept").wait_for(timeout=6000)
    title = t.locator("#dialogTitle").inner_text()
    click(t, "#accept")
    expect(t.locator("#modal")).not_to_be_visible()
    return title


def run(chrome):
    errors = []
    frames = []
    tabs = []
    for i in range(3):
        ctx = chrome.new_context(
            viewport={"width": [1366, 390, 412][i], "height": [850, 844, 860][i]},
            accept_downloads=True,
        )
        t = ctx.new_page()
        t.set_default_timeout(6500)
        t.on("pageerror", lambda e: errors.append(str(e)))
        t.on("websocket", lambda ws: ws.on("framereceived", lambda v: frames.append(v)))
        t.goto(BASE + "/#desk", timeout=90000)
        expect(t.locator("#readyText")).to_have_text("Offline ready", timeout=30000)
        expect(t.locator("#new")).to_be_visible()
        ctx.set_offline(True)
        t.reload()
        expect(t.locator("#new")).to_be_visible()
        assert not t.evaluate("navigator.onLine")
        tabs.append(t)
    a, b, c = tabs
    click(a, "#new")
    for k, v in {
        "by": "Gate A",
        "site": "West entrance",
        "item": "Torches",
        "qty": "12",
        "note": "Pack spare batteries",
    }.items():
        a.locator("#" + k).fill(v)
    click(a, "#urgent")
    click(a, "#request button")
    shot(a, "request")
    first = qr(a, "first")
    assert give(b, first) == "Review handoff"
    assert give(b, first) == "Already on this desk"
    b.reload()
    expect(b.locator(".supply")).to_have_count(1)
    shot(b, "courier")
    click(b, "[data-act=show]")
    second = qr(b, "second")
    assert give(c, second) == "Review handoff"

    def offer(tab, name, qty):
        click(tab, "[data-act=offer]")
        tab.locator("#by").fill(name)
        tab.locator("#qty").fill(str(qty))
        click(tab, "#update button")
        return qr(tab, name)

    offer(b, "Runner", 4)
    pledged = offer(c, "Depot", 12)
    give(b, pledged)
    expect(b.locator(".warning")).to_contain_text("4 extra")
    shot(b, "conflict")
    click(b, "[data-act=withdraw]")
    click(b, "#update button")
    give(c, qr(b, "withdrawn"))
    expect(c.locator(".warning")).to_have_count(0)
    click(b, "[data-act=show]")
    if "Depot" not in b.locator("#caption").inner_text():
        click(b, "#forward")
    give(a, qr(b, "relayed"))
    click(a, "[data-act=received]")
    click(a, "#update button")
    signed = qr(a, "receipt")
    give(b, signed)
    click(b, "[data-act=show]")
    if "received" not in b.locator("#caption").inner_text():
        click(b, "#forward")
    give(c, qr(b, "returned"))
    for t in tabs:
        t.reload()
        expect(t.locator(".numbers")).to_contain_text("12 received")
        assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
    shot(a, "receipt-desk")
    print(
        "PASS offline: reload, A to B to C, replay, independent offers, withdrawal, receipt return",
        flush=True,
    )
    for t in tabs:
        t.context.set_offline(False)
    key = None
    for t in tabs:
        click(t, "#sync")
        if key is None:
            click(t, "#gen")
            key = t.locator("#seed").input_value()
        else:
            t.locator("#seed").fill(key)
        click(t, "#on")
        expect(t.locator("#conn")).to_contain_text("Synced", timeout=30000)
    expect(a.locator(".loghead")).to_contain_text("5 RECORDS", timeout=20000)
    click(c, "#new")
    c.locator("#item").fill("Bags")
    c.locator("#site").fill("West")
    click(c, "#request button")
    click(c, "#close")
    expect(b.locator(".supply")).to_have_count(2, timeout=20000)
    expect(a.locator(".supply")).to_have_count(2, timeout=20000)
    assert frames and not errors, (frames, errors)
    print(
        "PASS sync: encrypted reconnect, cross-device WebSocket propagation, no browser exceptions"
    )
    for t in tabs:
        t.context.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            channel="chrome" if sys.platform == "win32" else None
        )
        try:
            run(browser)
        finally:
            browser.close()
