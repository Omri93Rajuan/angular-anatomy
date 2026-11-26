import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collect } from "../extension/js/collector.js";
import { graphLayout, branch, injectorGraph } from "../extension/js/visual.js";
test("manifest v3 has no host permissions or network access", () => {
  const m = JSON.parse(readFileSync("extension/manifest.json", "utf8"));
  assert.equal(m.manifest_version, 3);
  assert.equal(m.permissions, undefined);
  assert.equal(m.host_permissions, undefined);
  assert.match(m.content_security_policy.extension_pages, /script-src 'self'/);
});
test("collector serializes as a standalone function without external module references", () => {
  const c = Function("return (" + collect.toString() + ")")();
  assert.equal(typeof c, "function");
  assert.doesNotMatch(collect.toString(), /import\(/);
});
test("branch traversal terminates on cycles", () => {
  assert.deepEqual(
    [
      ...branch(
        [
          { id: "a", parent: "b" },
          { id: "b", parent: "a" },
          { id: "c", parent: "b" },
        ],
        "a",
      ),
    ].sort(),
    ["a", "b", "c"],
  );
});
test("branch excludes siblings", () => {
  assert.deepEqual(
    [
      ...branch(
        [
          { id: "a", parent: null },
          { id: "b", parent: "a" },
          { id: "c", parent: "a" },
          { id: "d", parent: "b" },
        ],
        "b",
      ),
    ].sort(),
    ["b", "d"],
  );
});
test("graph places producers before consumers", () => {
  const p = graphLayout(
    [{ id: "a" }, { id: "b" }, { id: "c" }],
    [
      { producer: "a", consumer: "b" },
      { producer: "b", consumer: "c" },
    ],
  );
  assert.ok(p.get("a").x < p.get("b").x && p.get("b").x < p.get("c").x);
});
test("graph cycles and invalid edges remain bounded", () => {
  const p = graphLayout(
    [{ id: "a" }, { id: "b" }],
    [
      { producer: "a", consumer: "b" },
      { producer: "b", consumer: "a" },
      { producer: "x", consumer: "b" },
    ],
  );
  assert.equal(p.size, 2);
  assert.notEqual(p.get("a").y, p.get("b").y);
});
test("injector graph follows resolution order", () => {
  const p = injectorGraph({
    injectors: [
      { id: "a", name: "element", kind: "element", providers: [] },
      { id: "b", name: "root", kind: "environment", providers: null },
    ],
  });
  assert.deepEqual(p.edges, [{ producer: "a", consumer: "b" }]);
});
import { safePaintValue } from "../extension/js/visual.js";
test("paint value validator rejects network-bearing and escaped CSS", () => {
  for (const v of [
    "url(https://example.com/x)",
    'image-set("https://example.com/a" 1x)',
    "u\\72l(https://example.com/x)",
    "var(--payload)",
    "<script>",
  ])
    assert.equal(safePaintValue(v), false, v);
  assert.equal(
    safePaintValue("linear-gradient(90deg, rgb(255, 0, 0), rgb(0, 0, 255))"),
    true,
  );
});
