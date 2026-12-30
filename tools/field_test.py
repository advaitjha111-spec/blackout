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
    assert t.locator("#packet").evaluate(
        "c => c.clientWidth <= innerWidth && c.closest('dialog').scrollWidth <= innerWidth"
    )
    path = out / (name + ".png")
    with t.expect_download() as downloading:
        click(t, "#download")
    downloading.value.save_as(path)
    click(t, "#close")
    return path


def give(t, path):
    click(t, "#scan")
    with t.expect_file_chooser() as picker:
        click(t, "#photo")
    picker.value.set_files(path)
    t.locator("#accept").wait_for(timeout=6000)
    title = t.locator("#dialogTitle").inner_text()
    click(t, "#accept")
    expect(t.locator("#modal")).not_to_be_visible()
    return title


def dashboard_offline(chrome):
    t = chrome.new_page(viewport={"width": 390, "height": 844})
    t.context.route("**/field.mesh", lambda r: r.abort())
    t.goto(BASE + "/#dashboard")
    expect(t.locator("#readyText")).to_have_text("Offline ready", timeout=30000)
    click(t, "#ready")
    expect(t.locator("#cacheState")).to_contain_text("3D incomplete", timeout=45000)
    click(t, "#close")
    t.context.set_offline(True)
    t.reload()
    click(t, "[data-tool=new]")
    for key, value in {"site": "Camp", "item": "Water", "qty": "2"}.items():
        t.locator("#" + key).fill(value)
    click(t, "#request button")
    expect(t.locator("#packet")).to_be_visible()
    click(t, "#close")
    click(t, 'nav [href="#dashboard"]')
    for i in (0, 2, 3, 1):
        click(t, f'[data-filter="{i}"]')
        expect(t.locator("#queue a")).to_have_count(int(i in (0, 1)))
    click(t, "#queue a")
    expect(t.locator(".supply:focus")).to_have_count(1)
    t.context.close()
    print("PASS dashboard filters and offline request without terrain", flush=True)


def review(chrome):
    t = chrome.new_page()
    errors = []
    t.on("pageerror", lambda e: errors.append(str(e)))
    t.goto(BASE + "/#home")
    assert t.locator(".island img").evaluate(
        "async img=>{await img.decode();return img.naturalWidth>0}"
    )
    click(t, ".enter")
    click(t, "[data-tool=new]")
    click(t, "#close")
    expect(t.locator("#new")).to_be_visible()
    click(t, ".brand")
    click(t, "nav a[href='#lab']")
    click(t, "#tourMode")
    click(t, "#play")
    expect(t.locator("#step")).to_have_text("Step 1 of 10")
    click(t, "#play")
    expect(t.locator("#play")).to_have_text("Resume")
    click(t, "#play")
    expect(t.locator("#step")).to_have_text("Step 2 of 10", timeout=9000)
    click(t, "#reset")
    click(t, ".brand")
    for width in (390, 1366):
        t.set_viewport_size({"width": width, "height": 844})
        click(t, "#learn")
        stock = t.locator("#stock")
        expect(stock).to_be_visible()
        expect(t.locator("#sendOffer")).to_be_enabled()
        if width == 390:
            click(t, "#sendOffer")
            expect(stock).to_have_value("80")
            click(t, "[data-count='60']")
            click(t, "#retryLesson")
            t.locator("#trace").scroll_into_view_if_needed()
            click(t, "#steps li:first-child button")
            expect(t.locator("#steps li").nth(1)).to_have_attribute(
                "aria-current", "step", timeout=9000
            )
            expect(
                t.locator("#pauseRoute, #replayRoute, .opening .motion, .chapter")
            ).to_have_count(0)
            click(t, "#steps li:nth-child(4) button")
            expect(t.locator("#exercise h3")).to_contain_text("20 are still needed")
            click(t, "#returnOffer")
        stock.press("End")
        expect(t.locator("#outcome")).to_contain_text("70 extra")
        stock.press("Home")
        expect(t.locator("#outcome")).to_contain_text("needs 80")
        for _ in range(8):
            stock.press("ArrowRight")
        expect(t.locator("#outcome")).to_contain_text("Exactly 200")
        click(t, "#balanceOffer")
        expect(stock).to_have_value("150")
        click(t, "#balanceOffer")
        expect(t.locator("#outcome")).to_contain_text("70 stay")
        click(t, "#sendOffer")
        click(t, "[data-count='80']")
        expect(t.locator("#feedback")).to_contain_text("promise")
        click(t, "[data-count='60']")
        expect(t.locator("#exercise h3")).to_contain_text("20 blankets")
        click(t, "#nextLesson")
        expect(t.locator("#feedback")).to_contain_text("Duplicate ignored")
        click(t, "#exercise a")
        expect(t.locator(".supply")).to_have_count(0)
        expect(t.locator(".empty")).to_be_visible()
        click(t, ".brand")
        expect(t.locator("#learn")).to_be_visible()
        t.wait_for_timeout(850)
        shot(t, f"overview{width}")
        for page in ("guide", "privacy", "lab"):
            click(
                t,
                f'footer a[href="#{page}"]' if page != "lab" else 'nav a[href="#lab"]',
            )
            expect(
                t.locator(".reading" if page != "lab" else "#compare")
            ).to_be_visible()
            assert t.evaluate("document.documentElement.scrollWidth <= innerWidth")
        for index, label in enumerate(["River Camp", "Warehouse", "Hill Camp"]):
            click(t, f"#place{index}")
            expect(t.locator("#siteInfo")).to_contain_text(label)
        for amount, expected in [
            (15, "70 extra"),
            (1, "70 short"),
            (8, "Exactly enough"),
        ]:
            t.locator("#supplyRange").press("Home")
            for _ in range(amount - 1):
                t.locator("#supplyRange").press("ArrowRight")
            click(t, "#compare")
            expect(t.locator("#balance")).to_have_text(expected)
            click(t, "#again")
            expect(t.locator("#checkResult")).to_contain_text("added 0 records")
            click(t, "#alter")
            expect(t.locator("#checkResult")).to_contain_text("Rejected")
            allocation = t.locator("#allocation")
            allocation.press("Home")
            increments = {15: 6, 1: 0, 8: 3}[amount]
            for _ in range(increments):
                allocation.press("ArrowRight")
            river_qty = 170 + 5 * increments
            hill_qty = 270 - river_qty
            expect(t.locator("#tradeoff")).to_contain_text(f"{river_qty} of 200")
            if amount == 15:
                shot(t, f"challenge{width}")
            click(t, "#redirect")
            expect(t.locator("#balance")).to_have_text("0 of 270 received")
            expect(t.locator("#siteInfo")).to_contain_text(f"gap is {100 - hill_qty}")
            first, second = (
                ("hillReceipt", "riverReceipt")
                if amount == 1
                else ("riverReceipt", "hillReceipt")
            )
            click(t, "#" + first)
            expect(t.locator("#balance")).to_have_text(
                f"{hill_qty if amount == 1 else river_qty} of 270 received"
            )
            click(t, "#" + second)
            expect(t.locator("#balance")).to_have_text("270 received · 30 still needed")
            expect(t.locator("#summary0")).to_have_text(f"{river_qty} received")
            expect(t.locator("#summary1")).to_have_text(f"{hill_qty} received")
            click(t, "#again")
            expect(t.locator("#checkResult")).to_contain_text("added 0 records")
            expect(t.locator("#balance")).to_have_text("270 received · 30 still needed")
            assert t.evaluate("document.documentElement.scrollWidth <= innerWidth")
            if amount == 8:
                shot(t, f"confirmed{width}")
                click(t, "#fieldLink")
                expect(t.locator("#setup")).to_be_visible()
                click(t, 'nav a[href="#lab"]')
                expect(t.locator("#compare")).to_be_visible()
            else:
                click(t, "#restart")
        click(t, "#tourMode")
        click(t, "#testMode")
        expect(t.locator("#proof")).to_be_hidden()
        click(t, "#tourMode")
        for step in range(1, 11):
            click(t, "#advance")
            expect(t.locator("#step")).to_have_text(f"Step {step} of 10")
            assert t.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert t.locator("#raster").evaluate("c => c.clientWidth <= 105")
            if step == 6:
                shot(t, f"lab{width}")
        if width == 390:
            click(t, "#play")
            expect(t.locator("#step")).to_have_text("Step 1 of 10")
        else:
            click(t, "#advance")
            expect(t.locator("#new")).to_be_visible()
            click(t, 'nav a[href="#lab"]')
            click(t, "#tourMode")
        click(t, "#reset")
        expect(t.locator("#step")).to_have_text("Step 0 of 10")
        click(t, ".brand")
    click(t, 'footer a[href="#guide"]')
    click(t, '.reading a[href="#desk"]')
    expect(t.locator("#new")).to_be_visible()
    click(t, 'footer a[href="#privacy"]')
    click(t, '.reading a[href="#home"]')
    click(t, 'footer a[href="#privacy"]')
    click(t, '.reading a[href="#desk"]')
    click(t, 'footer a[href="#guide"]')
    click(t, '.reading a[href="#privacy"]')
    click(t, 'nav a[href="#guide"]')
    click(t, '.reading a[href="#lab"]')
    expect(t.locator("#compare")).to_be_visible()
    assert not errors, errors
    t.close()
    print(
        "PASS guide, privacy, stock controls, all ten steps at both widths", flush=True
    )


def transfer(chrome):
    a, b, c = [
        chrome.new_page(viewport={"width": 390, "height": 844}) for _ in range(3)
    ]
    for t in (a, b, c):
        t.set_default_timeout(7000)
        t.goto(BASE + "/#desk", timeout=90000)
        expect(t.locator("#readyText")).to_have_text("Offline ready", timeout=30000)
        t.context.set_offline(True)

    def request(site):
        click(a, "#new")
        for k, v in {
            "site": site,
            "by": "Camp desk",
            "item": "Blankets",
            "qty": "12",
        }.items():
            a.locator("#" + k).fill(v)
        click(a, "#request button")
        return qr(a, site)

    river = request("River")
    for t, n in [(b, 8), (c, 9)]:
        give(t, river)
        click(t, "[data-act=offer]")
        t.locator("#by").fill("Desk " + str(n))
        t.locator("#qty").fill(str(n))
        click(t, "#update button")
        path = qr(t, "offer" + str(n))
        give(a, path)
    give(b, path)
    give(b, request("Hill"))
    click(b, "[data-act=move]")
    click(b, "#transfer button")
    expect(b.locator("#transfer")).to_be_visible()
    shot(b, "transfer")
    click(b, "#checkMove")
    click(b, "#transfer button")
    for i in range(3):
        expect(b.locator("#position")).to_contain_text(f"{i + 1} of 3")
        with b.expect_download() as d:
            click(b, "#download")
        path = out / f"split{i}.png"
        d.value.save_as(path)
        give(a, path)
        if i < 2:
            click(b, "#forward")
    assert give(a, path) == "Already on this desk"
    for t in (a, b):
        t.reload()
        for site, total in [("River", 12), ("Hill", 5)]:
            expect(
                t.locator(".supply").filter(has_text=site).locator(".numbers")
            ).to_contain_text(f"{total} promised")
    a.locator(".supply").filter(has_text="Hill").locator("[data-act=received]").click()
    a.locator("#actual").fill("3")
    expect(a.locator("#impact")).to_contain_text("9 units will be open")
    click(a, "#update button")
    short = qr(a, "short")
    give(b, short)
    assert give(b, short) == "Already on this desk"
    b.reload()
    expect(b.locator(".supply").filter(has_text="Hill")).to_contain_text(
        "3 of 5 received"
    )
    click(b, "#handover")
    expect(b.locator("#inside")).to_contain_text("Short deliveries (1)")
    shot(b, "handover")
    with b.expect_download() as dl:
        click(b, "#csv")
    import csv

    with dl.value.path().open(encoding="utf-8-sig") as report:
        row = next(r for r in csv.DictReader(report) if r["Camp"] == "Hill")
        assert (row["Received"], row["Open"], row["Promised"]) == ("3", "9", "0")
    for t in (a, b, c):
        t.close()
    print("PASS offline transfer, partial replacement, replay and reload", flush=True)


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
    for selector in ("#ready", "#setup"):
        click(b, selector)
        expect(b.locator("#install")).to_be_visible()
        click(b, "#close")
    click(a, "#profileBtn")
    a.locator("#name").fill("River desk")
    click(a, "#profile button")
    expect(a.locator("#profileBtn")).to_contain_text("River desk")
    click(a, "#sync")
    a.locator("#seed").fill("short")
    click(a, "#on")
    expect(a.locator("#error")).to_contain_text("complete channel key")
    click(a, "#close")
    click(a, "#new")
    click(a, "#request button")
    assert not a.locator("#request").evaluate("f=>f.checkValidity()")
    a.keyboard.press("Escape")
    click(a, "#new")
    for k, v in {
        "by": "River desk",
        "site": "River Camp",
        "item": "Blankets",
        "qty": "12",
        "note": "Pack in dry bags",
    }.items():
        a.locator("#" + k).fill(v)
    click(a, "#urgent")
    click(a, "#request button")
    shot(a, "request")
    a.context.grant_permissions(["clipboard-read", "clipboard-write"])
    a.bring_to_front()
    click(a, "#copy")
    expect(a.locator("#copy")).to_have_text("Copied")
    packet = a.evaluate("navigator.clipboard.readText()")
    assert packet.startswith("BR1:")
    image = a.locator("#packet").evaluate("el=>el.toDataURL()")
    first = qr(a, "first")
    click(a, "#scan")
    click(a, "#inside summary")
    a.locator("#raw").fill("invalid")
    click(a, "#decode")
    expect(a.locator("#error")).to_contain_text("Invalid")
    a.locator("#raw").fill(packet)
    click(a, "#decode")
    expect(a.locator("#dialogTitle")).to_have_text("Already on this desk")
    click(a, "#accept")
    click(b, "#scan")
    b.evaluate(
        "()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('denied')}}"
    )
    click(b, "#cam")
    expect(b.locator("#error")).to_contain_text("Allow camera")
    click(b, "#close")
    assert give(b, first) == "Review handoff"
    assert give(b, first) == "Already on this desk"
    click(b, "#scan")
    b.evaluate(
        """async url=>{
      const img=new Image();img.src=url;await img.decode();
      const feed=document.createElement('canvas');feed.width=1280;feed.height=720;
      const ctx=feed.getContext('2d');
      navigator.mediaDevices.getUserMedia=async()=>{
        const stream=feed.captureStream(12);
        window.track=stream.getVideoTracks()[0];
        ctx.fillStyle='#ddd';ctx.fillRect(0,0,1280,720);
        ctx.drawImage(img,320,40,640,640);
        return stream;
      }
    }""",
        image,
    )
    click(b, "#cam")
    expect(b.locator("#dialogTitle")).to_have_text(
        "Already on this desk", timeout=10000
    )
    assert b.evaluate("window.track.readyState==='ended'")
    click(b, "#accept")
    print(
        "PASS setup, validation, copy, paste, camera denial and simulated camera",
        flush=True,
    )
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

    offer(b, "Local team", 4)
    pledged = offer(c, "Warehouse", 12)
    give(b, pledged)
    click(b, "[data-act=show]")
    click(b, "#forward")
    expect(b.locator("#position")).to_contain_text("2 of 2")
    click(b, "#back")
    expect(b.locator("#position")).to_contain_text("1 of 2")
    click(b, "#close")
    expect(b.locator(".warning")).to_contain_text("4 extra")
    click(a, "#new")
    a.locator("#site").fill("Hill Camp")
    a.locator("#item").fill("Blankets")
    a.locator("#qty").fill("30")
    click(a, "#request button")
    give(b, qr(a, "hill"))
    expect(b.locator(".alternative")).to_contain_text("Hill Camp could use 4")
    b.locator("#filter").select_option("extra")
    expect(b.locator(".supply:visible")).to_have_count(1)
    b.locator("#findCamp").fill("Hill")
    expect(b.locator("#noCards")).to_be_visible()
    b.locator("#filter").select_option("open")
    expect(b.locator(".supply:visible")).to_have_count(1)
    b.locator("#findCamp").fill("")
    b.locator("#filter").select_option("all")
    shot(b, "conflict")
    click(b, "[data-act=withdraw]")
    click(b, "#update button")
    give(c, qr(b, "withdrawn"))
    expect(c.locator(".warning")).to_have_count(0)
    click(b, "[data-act=show]")
    if "Warehouse" not in b.locator("#caption").inner_text():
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
        expect(t.locator(".numbers").first).to_contain_text("12 received")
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
    expect(a.locator(".loghead")).to_contain_text("6 records", timeout=20000)
    click(c, "#new")
    c.locator("#item").fill("Bags")
    c.locator("#site").fill("West")
    click(c, "#request button")
    click(c, "#close")
    expect(b.locator(".supply")).to_have_count(3, timeout=20000)
    expect(a.locator(".supply")).to_have_count(3, timeout=20000)
    a.locator("#filter").select_option("done")
    expect(a.locator(".supply:visible")).to_have_count(1)
    a.locator("#filter").select_option("waiting")
    expect(a.locator("#noCards")).to_be_visible()
    a.locator("#filter").select_option("all")
    a.bring_to_front()
    click(a, "#sync")
    click(a, "#copyKey")
    assert a.evaluate("navigator.clipboard.readText()") == key
    click(a, "#off")
    expect(a.locator("#conn")).to_have_text("Local only")
    click(a, "#profileBtn")
    click(a, "#wipe")
    click(a, "#erase")
    expect(a.locator("#setup")).to_be_visible()
    a.reload()
    expect(a.locator("#setup")).to_be_visible()
    expect(b.locator(".supply")).to_have_count(3)
    assert frames and not errors, errors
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
            dashboard_offline(browser)
            transfer(browser)
            review(browser)
            run(browser)
        finally:
            browser.close()
