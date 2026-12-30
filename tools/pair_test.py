from field_test import BASE, click, expect, out, sync_playwright


def connect(a, b):
    click(a, "#invite")
    click(b, "#joinPeer")
    for i, (src, dst) in enumerate(((a, b), (b, a))):
        src.locator("#pairCode").wait_for()
        src.wait_for_timeout(350)
        path = out / f"localpair{i}.png"
        src.locator("#pairCode").screenshot(path=path)
        if i:
            click(dst, "#scanReply")
        dst.locator("#image").set_input_files(path)
        dst.wait_for_timeout(500)

    for t in (a, b):
        expect(t.locator("#nearby")).to_contain_text("connected", timeout=18000)


def pair(browser):
    a, b = [browser.new_page(viewport={"width": 390, "height": 844}) for _ in range(2)]
    for t in (a, b):
        t.on("pageerror", lambda e: print(str(e)))
        t.set_default_timeout(12000)
        t.goto(BASE + "/#desk", timeout=90000)
        expect(t.locator("#readyText")).to_have_text("Offline ready", timeout=30000)
        # Block web requests but leave the local peer transport enabled.
        t.context.route("**/*", lambda route: route.abort())
        t.reload()
        click(t, "#nearby")
    connect(a, b)
    click(a, "#new")
    for k, v in {
        "by": "Camp",
        "site": "River Camp",
        "item": "Blankets",
        "qty": "12",
    }.items():
        a.locator("#" + k).fill(v)
    click(a, "#request button")
    expect(a.locator("#modal")).not_to_be_visible()
    click(b, "[data-act=offer]")
    b.locator("#qty").fill("7")
    click(b, "#update button")
    expect(b.locator("#modal")).not_to_be_visible()
    click(a, "[data-act=received]")
    a.locator("#actual").fill("5")
    click(a, "#update button")
    expect(a.locator("#modal")).not_to_be_visible()
    for t in (a, b):
        expect(t.locator(".numbers")).to_contain_text("5 received")
        expect(t.locator(".numbers")).to_contain_text("7 open")
        expect(t.locator("#localPending")).to_be_empty()
    b.screenshot(path=out / "paired.png", full_page=True)
    click(a, "#nearby")
    click(a, "#endPeer")
    expect(b.locator("#nearby")).to_have_text("Nearby sync")
    click(a, "#new")
    a.locator("#site").fill("Hill Camp")
    a.locator("#item").fill("Lamps")
    a.locator("#qty").fill("4")
    click(a, "#request button")
    click(a, "#close")
    expect(b.locator(".supply")).to_have_count(1)
    for t in (a, b):
        click(t, "#nearby")
    connect(b, a)
    for t in (a, b):
        expect(t.locator(".supply")).to_have_count(2)
        expect(t.locator("#localPending")).to_be_empty()
    print(
        "PASS direct peer sync without HTTP after load, bidirectional offer, short receipt and disconnect"
    )


if __name__ == "__main__":
    import sys

    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel="chrome" if sys.platform == "win32" else None
        )
        pair(browser)
        browser.close()
