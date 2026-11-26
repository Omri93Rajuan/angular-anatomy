"""Requires scripts/build-fixture.mjs to have installed a real Angular major."""

from pathlib import Path
import functools, http.server, threading, os, re
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
server = http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0),
    functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root)),
)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/fixtures/.generated/index.html"
collector = (
    (root / "extension/js/collector.js")
    .read_text()
    .replace("export function collect", "function collect")
)
with sync_playwright() as p:
    executable = os.environ.get("CHROMIUM_PATH")
    browser = p.chromium.launch(executable_path=executable, args=["--no-sandbox"])
    page = browser.new_page()
    page.on("pageerror", lambda e: print("PAGE ERROR:", e))
    page.goto(url)
    page.wait_for_function("window.fixtureReady || window.fixtureError")
    assert not page.evaluate("window.fixtureError"), page.evaluate(
        "window.fixtureError"
    )

    def run(request):
        return page.evaluate(
            "(request)=>{" + collector + ";return collect(request)}", request
        )

    s = run({"kind": "snapshot"})
    print("Runtime:", s["version"], s["capabilities"])
    assert s["status"] == "ok", s
    assert len([n for n in s["nodes"] if n["tag"] == "app-child"]) == 2, s
    child = next(n for n in s["nodes"] if n["tag"] == "app-child")
    d = run({"kind": "detail", "id": child["id"], "values": False})
    major = int(s["version"].split(".")[0])
    assert child["parent"] is not None
    if major >= 16:
        assert (
            d["signals"]["mode"] in ["fields", "graph"]
            and len(d["signals"]["nodes"]) >= 1
        ), d
    if s["capabilities"]["providers"]:
        assert any(i["providers"] is not None for i in d["injectors"]), d
    if s["capabilities"]["signalGraph"]:
        assert d["signals"]["mode"] == "graph" and len(d["signals"]["edges"]) >= 1, d
    if s["capabilities"]["dependencies"] and major >= 14:
        assert any("ScopedService" in x["name"] for x in (d["dependencies"] or [])), d
    if major >= 14:
        page.goto(url + "?standalone" + ("&zoneless" if major >= 18 else ""))
        page.wait_for_function("window.fixtureReady || window.fixtureError")
        assert not page.evaluate("window.fixtureError")
        standalone = run({"kind": "snapshot"})
        assert (
            len([n for n in standalone["nodes"] if n["tag"] == "app-child"]) == 2
        ), standalone
    page.goto(url + "?prod")
    page.wait_for_function("window.fixtureReady || window.fixtureError")
    assert not page.evaluate("window.fixtureError")
    prod = run({"kind": "snapshot"})
    assert (
        prod["status"] == "limited"
        and prod["nodes"]
        and all(node["kind"] == "dom" for node in prod["nodes"])
    ), prod
    browser.close()
    print(f"Angular {major} development + production fixture passed.")
server.shutdown()
