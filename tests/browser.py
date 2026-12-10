"""Chromium contract tests. Angular APIs in mock.html are synthetic, not a framework install."""

from pathlib import Path
import os, threading, http.server, functools, json, tempfile, re
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
passed = []


def check(name, condition):
    assert condition, name
    passed.append(name)
    print("PASS", name, flush=True)


def runtime(page, req):
    return page.evaluate("req=>window.testCollect({schema: 1, ...req})", req)


# Offline browser mode uses the exact compiled script bodies on about:blank.
# This avoids a network dependency; it does not exercise extension-module loading.
def compiled(name):
    src = (ROOT / "extension" / "js" / f"{name}.js").read_text()
    return re.sub(
        r"^import .*?;\s*|^export \{.*$|^export (?=(?:function|class|const|async)\b)",
        "",
        src,
        flags=re.M,
    )


with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=(
            os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium")
            if Path(os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium")).exists()
            else None
        ),
        args=["--no-sandbox"],
    )
    ctx = browser.new_context(
        viewport={"width": 1400, "height": 850}, accept_downloads=True
    )
    app = ctx.new_page()
    app.set_viewport_size({"width": 420, "height": 760})
    panel = ctx.new_page()
    panel.set_default_timeout(6000)
    errors = []
    panel.on("pageerror", lambda e: errors.append(str(e)))

    def open_app(mode):
        app.goto("about:blank")
        app.set_content(
            (ROOT / "fixtures" / "mock.html").read_text().split("<script")[0]
            + "</body></html>"
        )
        source = (ROOT / "fixtures" / "mock.js").read_text()
        code, count = re.subn(
            r"params\.get\((?:'|\")mode(?:'|\")\)\s*\|\|\s*(?:'|\")modern(?:'|\")",
            json.dumps(mode),
            source,
            count=1,
        )
        assert count == 1, "Could not set synthetic Angular mode"
        app.evaluate("()=>{" + code + "}")
        app.evaluate(
            "source=>{eval(source + ';window.testCollect=__AngularAnatomyRuntime.run')}",
            (ROOT / "extension/runtime.js").read_text(),
        )
        return runtime(app, {"kind": "snapshot"})

    s = open_app("modern")
    app.evaluate(
        "()=>{window.__discoveryCalls=0;const original=ng.getComponent;ng.getComponent=(...args)=>{window.__discoveryCalls++;return original(...args)}}"
    )
    runtime(app, {"kind": "watch-start"})
    runtime(app, {"kind": "watch-result"})
    runtime(app, {"kind": "watch-stop"})
    runtime(app, {"kind": "pick-result"})
    check(
        "lightweight requests skip component discovery",
        app.evaluate("window.__discoveryCalls") == 0,
    )
    check("modern component discovery", s["status"] == "ok" and len(s["nodes"]) == 8)
    check(
        "paint capture includes real text and inline SVG",
        any(p.get("text") == "Get started" for p in s["visual"]["items"])
        and sum(p["kind"] == "svg" for p in s["visual"]["items"]) == 2,
    )
    check(
        "DOM frames carry geometry only",
        any(p["kind"] == "frame" for p in s["visual"]["items"])
        and all(
            "text" not in p and "image" not in p and "svg" not in p
            for p in s["visual"]["items"]
            if p["kind"] == "frame"
        ),
    )
    check(
        "expanded visual capture tier is explicit",
        runtime(app, {"kind": "snapshot", "visualBudget": "expanded"})["visual"][
            "budget"
        ]
        == "expanded",
    )
    watch = runtime(app, {"kind": "watch-start"})
    check("follow changes watcher starts", watch["watching"] and watch["revision"] == 0)
    app.evaluate(
        "()=>document.querySelector('app-card').classList.add('anatomy-watch-test')"
    )
    app.wait_for_timeout(10)
    check(
        "follow changes watcher observes DOM changes",
        runtime(app, {"kind": "watch-result"})["revision"] > 0,
    )
    check(
        "follow changes watcher stops",
        not runtime(app, {"kind": "watch-stop"})["watching"],
    )
    check(
        "gradient and border radius captured",
        any(
            "gradient" in p["style"].get("background-image", "")
            for p in s["visual"]["items"]
        )
        and any(
            p["style"].get("border-top-left-radius") == "25px"
            for p in s["visual"]["items"]
        ),
    )
    check(
        "visual capture can be disabled",
        "visual" not in runtime(app, {"kind": "snapshot", "visual": False}),
    )
    app.evaluate(
        """()=>{const e=document.querySelector('app-card');const privateEl=document.createElement('div');privateEl.setAttribute('data-anatomy-private','');privateEl.textContent='PRIVATE_DO_NOT_CAPTURE';e.append(privateEl);const input=document.createElement('input');input.value='PASSWORD_DO_NOT_CAPTURE';e.append(input);const editable=document.createElement('div');editable.contentEditable='true';editable.textContent='EDITABLE_DO_NOT_CAPTURE';e.append(editable);const c=document.createElement('canvas');c.width=16;c.height=16;c.style.cssText='width:16px;height:16px';c.getContext('2d').fillRect(0,0,16,16);e.append(c);const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('width','16');svg.setAttribute('height','16');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d','M0 0L16 16');path.setAttribute('onclick','alert(1)');svg.append(path);e.append(svg);}"""
    )
    safe = runtime(app, {"kind": "snapshot"})
    check(
        "private and editable content excluded",
        all(
            x not in json.dumps(safe["visual"])
            for x in [
                "PRIVATE_DO_NOT_CAPTURE",
                "PASSWORD_DO_NOT_CAPTURE",
                "EDITABLE_DO_NOT_CAPTURE",
            ]
        ),
    )
    check(
        "origin-clean canvas captured",
        any(
            p["kind"] == "image" and p["image"].startswith("data:image/png;base64,")
            for p in safe["visual"]["items"]
        ),
    )
    check("SVG event handlers excluded", "onclick" not in json.dumps(safe["visual"]))
    s = open_app("modern")
    card = next(n for n in s["nodes"] if n["tag"] == "app-card")
    check("ownership path and geometry", card["depth"] == 3 and card["rect"]["w"] > 0)
    check(
        "highlight is explicit and temporary",
        runtime(app, {"kind": "highlight", "id": card["id"], "durationMs": 250})[
            "highlighted"
        ]
        and app.locator("html > div[aria-hidden=true]").count() == 1,
    )
    app.wait_for_timeout(300)
    check(
        "highlight cleans up", app.locator("html > div[aria-hidden=true]").count() == 0
    )
    check(
        "page picker starts",
        runtime(app, {"kind": "pick-start", "timeoutMs": 10000})["picking"] == "active",
    )
    app.locator("app-card").first.click()
    picked = runtime(app, {"kind": "pick-result"})
    check(
        "page picker returns an Angular host",
        picked["picking"] == "selected" and picked["id"] == card["id"],
    )
    runtime(app, {"kind": "pick-start", "timeoutMs": 1000})
    check(
        "page picker cancels",
        runtime(app, {"kind": "pick-cancel"})["picking"] == "cancelled",
    )
    d = runtime(app, {"kind": "detail", "id": card["id"], "values": False})
    check(
        "injector path and providers",
        any(i["kind"] == "environment" for i in d["injectors"])
        and len(d["dependencies"]) == 2
        and all(i["injectorId"] for i in d["dependencies"]),
    )
    check(
        "signal graph normalization and bad edge rejection",
        d["signals"]["mode"] == "graph" and len(d["signals"]["edges"]) == 2,
    )
    check(
        "values omitted by default",
        all("value" not in n for n in d["signals"]["nodes"]),
    )
    d = runtime(app, {"kind": "detail", "id": card["id"], "values": True})
    check("opt-in primitive values", d["signals"]["nodes"][0]["value"] == "42")
    for m in ["legacy", "old", "fields", "broken", "prod", "none"]:
        s = open_app(m)
        if m in ["legacy", "old"]:
            check(m + " component discovery", len(s["nodes"]) == 8)
        elif m == "prod":
            check(
                "production DOM fallback is clearly labelled",
                s["status"] == "limited"
                and len(s["nodes"]) > 0
                and all(n["kind"] == "dom" for n in s["nodes"]),
            )
            dom_detail = runtime(
                app, {"kind": "detail", "id": s["nodes"][0]["id"], "values": False}
            )
            check(
                "DOM fallback withholds Angular metadata",
                not dom_detail["injectors"]
                and dom_detail["signals"]["mode"] == "unavailable"
                and any(
                    "DOM fallback" in warning for warning in dom_detail["warnings"]
                ),
            )
        elif m == "none":
            check(
                "none graceful empty state",
                s["status"] == "not-angular" and not s["nodes"],
            )
        else:
            card = next(n for n in s["nodes"] if n["tag"] == "app-card")
            d = runtime(app, {"kind": "detail", "id": card["id"], "values": True})
            check(
                m + " signal fallback",
                d["signals"]["mode"] == "fields"
                and len(d["signals"]["nodes"]) == 3
                and not d["signals"]["edges"],
            )
    s = open_app("modern")
    bundled = app.evaluate(
        "source=>{eval(source + ';globalThis.__aaResult=__AngularAnatomyRuntime.run({schema:1,kind:\"snapshot\",visual:false});');try{return globalThis.__aaResult}finally{delete globalThis.__aaResult}}",
        (ROOT / "extension" / "runtime.js").read_text(),
    )
    check(
        "bundled runtime executes in Chromium",
        bundled["status"] == "ok" and len(bundled["nodes"]) == len(s["nodes"]),
    )
    app.screenshot(path=str(ROOT / "docs" / "original-ui.png"))
    # Exercise the compiled panel and bridge with a deterministic browser-side transport stub.
    payload = {
        "snapshot": s,
        "runtime": (ROOT / "extension" / "runtime.js").read_text(),
        "details": {
            n["id"]: {
                str(v).lower(): runtime(
                    app, {"kind": "detail", "id": n["id"], "values": v}
                )
                for v in [False, True]
            }
            for n in s["nodes"]
        },
    }
    html = (ROOT / "extension" / "panel.html").read_text()
    css = (ROOT / "extension" / "panel.css").read_text()
    html, count = re.subn(
        r'<link\b[^>]*\bhref=["\']panel\.css["\'][^>]*>',
        "<style>" + css + "</style>",
        html,
        count=1,
    )
    assert count == 1, "Could not inline panel stylesheet"
    html, count = re.subn(
        r'<script\b[^>]*\bsrc=["\']js/panel\.js["\'][^>]*></script>', "", html, count=1
    )
    assert count == 1, "Could not remove panel module loader"
    import base64

    html = html.replace(
        'src="icons/32.png"',
        'src="data:image/png;base64,'
        + base64.b64encode((ROOT / "extension/icons/32.png").read_bytes()).decode()
        + '"',
    )
    panel.set_content(html)
    # Treat even a spoofed runtime response as untrusted.
    payload["snapshot"]["visual"]["items"][0]["style"][
        "background-image"
    ] = "url(https://example.invalid/secret)"
    payload["snapshot"]["visual"]["items"][0]["style"]["position"] = "fixed"
    panel.evaluate(
        'data=>{window.__panelPayload=data;window.fetch=async()=>new Response(data.runtime);window.chrome={runtime:{getURL:x=>x},devtools:{inspectedWindow:{eval:(expression,cb)=>{const match=expression.match(/run\\((\\{[^}]*\\})\\)/);if(!match){cb(null,{isException:true});return;}const r=JSON.parse(match[1]);const reply=r.kind==="snapshot"?structuredClone(data.snapshot):r.kind==="detail"?structuredClone(data.details[r.id][String(r.values)]):r.kind==="watch-start"||r.kind==="watch-result"?{watching:true,revision:0}:r.kind==="watch-stop"?{watching:false,revision:0}:r.kind==="highlight"?{highlighted:true}:{revealed:true};queueMicrotask(()=>cb(reply));}}}}}',
        payload,
    )
    panel.evaluate(
        "()=>{"
        + "\n".join(
            compiled(n)
            for n in [
                "collector",
                "protocol",
                "bridge",
                "rendering/graph",
                "visual",
                "panel",
            ]
        )
        + "}"
    )
    panel.wait_for_function(
        "document.querySelectorAll('.tree-item').length===8", timeout=5000
    )
    check("panel bridge + component tree", panel.locator(".tree-item").count() == 8)
    check(
        "Angular debug badge is shown",
        panel.locator("#runtime-badge").get_attribute("data-state") == "ready"
        and "Debug" in panel.locator("#runtime-badge").inner_text(),
    )
    check(
        "unsafe paint style rejected",
        panel.locator(".paint-fragment").first.evaluate(
            "e=>!e.style.backgroundImage.includes('url')&&e.style.position!=='fixed'"
        ),
    )
    panel.evaluate("()=>window.__panelPayload.snapshot.nodes[0].rect.w+=1")
    panel.get_by_role("button", name="Refresh", exact=True).click()
    panel.wait_for_selector(".tree-item.changed")
    check(
        "snapshot diff marks changed components",
        panel.locator(".plane.changed").count() >= 1,
    )
    panel.locator("#live").check()
    panel.wait_for_timeout(400)
    check("Follow changes UI uses watch transport", not errors)
    panel.locator("#live").uncheck()
    panel.locator(".tree-toggle").first.click()
    check("component tree collapses a branch", panel.locator(".tree-item").count() < 8)
    panel.locator(".tree-toggle").first.click()
    panel.wait_for_function("document.querySelectorAll('.tree-item').length===8")
    panel.get_by_role("searchbox").fill("Card")
    check("component filter", panel.locator(".tree-item").count() == 2)
    panel.locator(".tree-item").first.click()
    panel.wait_for_function(
        "document.querySelector('#detail').textContent.includes('OrdersService')"
    )
    check(
        "selection details",
        panel.locator("#detail").inner_text().find("OrdersService") >= 0,
    )
    panel.get_by_role("searchbox").fill("")
    panel.wait_for_function("document.querySelectorAll('.tree-item').length===8")
    check(
        "selection marks ancestor context",
        panel.locator(".tree-item.ancestor").count() > 0
        and panel.locator(".plane.selected").count() == 1,
    )
    panel.locator(".tree-item").first.hover()
    check(
        "tree hover highlights the matching layer",
        panel.locator(".tree-item.hovered").count() == 1
        and panel.locator(".plane.hovered").count() == 1,
    )
    panel.get_by_role("button", name="Signals", exact=True).click()
    panel.wait_for_selector("svg.graph")
    check("signal SVG rendered", panel.locator("svg.graph g[role=button]").count() == 4)
    panel.screenshot(path=str(ROOT / "docs" / "signals.png"))
    panel.locator("#values").check()
    panel.wait_for_function(
        "document.querySelector('#detail').textContent.includes('secret')", timeout=5000
    )
    panel.locator("svg.graph g[aria-label=secret]").click()
    panel.wait_for_function(
        "document.querySelector('#detail').textContent.includes('<img src=x onerror=alert(1)>')"
    )
    check(
        "untrusted signal text remains literal",
        panel.locator("#detail img").count() == 0,
    )
    panel.evaluate(
        "()=>{URL.createObjectURL=b=>{b.text().then(t=>window.exported=t);return 'blob:mock'};HTMLAnchorElement.prototype.click=function(){};}"
    )
    panel.get_by_role("button", name="Export JSON").click()
    panel.locator("#export-confirm").click()
    panel.wait_for_function("window.exported")
    data = json.loads(panel.evaluate("window.exported"))
    check(
        "export strips signal values",
        all("value" not in n for n in data["detail"]["signals"]["nodes"]),
    )
    check("export excludes captured UI", "visual" not in data["snapshot"])
    panel.get_by_role("button", name="Injectors", exact=True).click()
    check(
        "injector graph rendered",
        panel.locator("svg.graph g[role=button]").count() >= 3,
    )
    panel.screenshot(path=str(ROOT / "docs" / "injectors.png"))
    panel.get_by_role("button", name="3D layers", exact=True).click()
    check("3D planes rendered", panel.locator(".plane").count() == 7)
    check(
        "original UI painted in layers",
        panel.locator(".paint-text").filter(has_text="Get started").count() == 1
        and panel.locator(".paint-fragment svg").count() == 2,
    )
    check(
        "no application controls mounted",
        panel.locator(".paint-surface button").count() == 0,
    )
    check(
        "auto depth defaults on",
        panel.locator("#auto-depth").is_checked()
        and panel.locator("#spread").is_disabled(),
    )
    panel.locator("#auto-depth").uncheck()
    check(
        "manual separation becomes available",
        not panel.locator("#spread").is_disabled(),
    )
    before_spread = panel.locator(".layer").evaluate_all(
        "(els)=>els.map(e=>e.style.transform)"
    )
    panel.locator("#spread").evaluate(
        "(input)=>{input.value='95';input.dispatchEvent(new Event('input',{bubbles:true}))}"
    )
    after_spread = panel.locator(".layer").evaluate_all(
        "(els)=>els.map(e=>e.style.transform)"
    )
    check(
        "manual separation updates depth with a transition",
        before_spread != after_spread
        and "transform"
        in panel.locator(".layer").first.evaluate(
            "(el)=>getComputedStyle(el).transitionProperty"
        ),
    )
    panel.locator("#auto-depth").check()
    panel.locator("#front").click()
    check(
        "front view flattens depth",
        all(
            "translateZ(0px)" in v
            for v in panel.locator(".layer").evaluate_all(
                "(els)=>els.map(e=>e.style.transform)"
            )
        ),
    )
    check(
        "focus labels are the default",
        panel.locator("#labels").input_value() == "focus"
        and panel.locator(".plane-label:visible").count()
        < panel.locator(".plane").count(),
    )
    panel.locator("#labels").select_option("off")
    check("labels can be hidden", not panel.locator(".plane-label").first.is_visible())
    panel.screenshot(path=str(ROOT / "docs" / "front.png"))
    panel.locator("#labels").select_option("all")
    panel.locator("#front").click()
    panel.locator("#wrappers").check()
    check(
        "DOM boxes render on explicit opt-in", panel.locator(".paint-frame").count() > 0
    )
    panel.locator("#wrappers").uncheck()
    panel.locator("#focus").check()
    check("focus branch filters planes", panel.locator(".plane").count() == 1)
    panel.locator("#focus").uncheck()
    panel.locator("#search").fill("")
    panel.locator("#values").uncheck()
    panel.locator(".tree-item").first.click()
    panel.wait_for_function(
        "document.querySelector('#detail').textContent.includes('Signals')"
    )
    panel.screenshot(path=str(ROOT / "docs" / "preview.png"))
    panel.evaluate(
        """()=>{const s=window.__panelPayload.snapshot;s.status='limited';s.nodes=s.nodes.map(n=>({...n,kind:'dom',name:`DOM <${n.tag}>`,directives:[],strategy:'Unavailable',standalone:null}));s.capabilities={...s.capabilities,components:false,legacy:false};}"""
    )
    panel.get_by_role("button", name="Refresh", exact=True).click()
    panel.wait_for_selector("#dom-only-banner:not([hidden])")
    check(
        "DOM-only mode has one focused explanation",
        panel.locator("#dom-only-banner").count() == 1
        and panel.locator("#tree-title").text_content() == "Elements"
        and panel.locator("#runtime-badge").inner_text() == "DOM-only mode"
        and "DOM " not in panel.locator(".tree-item").first.inner_text(),
    )
    check(
        "DOM-only mode disables unavailable tabs",
        panel.get_by_role("button", name="Injectors", exact=True).is_disabled()
        and panel.get_by_role("button", name="Signals", exact=True).is_disabled(),
    )
    panel.locator("#dom-only-help").click()
    check(
        "DOM-only help describes the development build action",
        panel.locator("#dom-only-help-text").is_visible()
        and "ng serve" in panel.locator("#dom-only-help-text").inner_text(),
    )
    panel.locator("#dom-only-dismiss").click()
    check(
        "DOM-only banner dismisses for this session",
        panel.locator("#dom-only-banner").is_hidden(),
    )
    panel.evaluate(
        "()=>{const s=window.__panelPayload.snapshot;s.status='not-angular';s.nodes=[];s.capabilities={...s.capabilities,components:false,legacy:false};}"
    )
    panel.get_by_role("button", name="Refresh", exact=True).click()
    panel.wait_for_function(
        "document.querySelector('#runtime-badge').dataset.state==='missing'"
    )
    check(
        "non-Angular state disables inspection controls",
        panel.locator("#pick").is_disabled() and panel.locator("#live").is_disabled(),
    )
    check("no uncaught panel exceptions", not errors)
    browser.close()
    # Chrome actually loads the unpacked MV3 manifest in a separate browser profile.
    if os.environ.get("TEST_EXTENSION_INSTALL") == "1":
        with tempfile.TemporaryDirectory() as profile:
            context = p.chromium.launch_persistent_context(
                profile,
                executable_path=(
                    os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium")
                    if Path(
                        os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium")
                    ).exists()
                    else None
                ),
                args=[
                    "--no-sandbox",
                    f"--disable-extensions-except={ROOT}/extension",
                    f"--load-extension={ROOT}/extension",
                ],
                headless=False,
            )
            page = context.pages[0]
            page.goto("chrome://extensions/")
            page.wait_for_function(
                "document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list')?.shadowRoot?.querySelector('extensions-item')",
                timeout=10000,
            )
            names = page.evaluate(
                "Array.from(document.querySelector('extensions-manager').shadowRoot.querySelector('extensions-item-list').shadowRoot.querySelectorAll('extensions-item')).map(e=>e.data?.name)"
            )
            check("unpacked MV3 accepted by Chromium", "Angular Anatomy" in names)
            context.close()
print(f"{len(passed)} browser checks passed.")
