import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sessionIdentity } from "../extension/js/runtime/session.js";
import {
  publicAttributes,
  isPrivate,
} from "../extension/js/runtime/privacy.js";
import {
  discoveryBudget,
  visualBudget,
} from "../extension/js/runtime/budgets.js";
import { graphLayout, branch, injectorGraph } from "../extension/js/visual.js";
import { pushDescendants } from "../extension/js/runtime/dom-traversal.js";
test("manifest v3 has no host permissions or network access", () => {
  const m = JSON.parse(readFileSync("extension/manifest.json", "utf8"));
  assert.equal(m.manifest_version, 3);
  assert.equal(m.permissions, undefined);
  assert.equal(m.host_permissions, undefined);
  assert.match(m.content_security_policy.extension_pages, /script-src 'self'/);
});
test("packaged runtime is a closed local bundle", () => {
  const source = readFileSync("extension/runtime.js", "utf8");
  assert.match(source, /__AngularAnatomyRuntime/);
  assert.doesNotMatch(source, /\bimport\s*(?:\(|["'])/);
  assert.doesNotMatch(source, /https?:\/\//);
});
test("session identity survives reinjection and does not retain objects in a strong map", () => {
  const previous = globalThis.document;
  globalThis.document = {};
  try {
    const first = sessionIdentity();
    const component = {};
    const element = {};
    assert.equal(first(component, "cmp"), sessionIdentity()(component, "cmp"));
    assert.notEqual(first(component, "cmp"), first(element, "dom"));
    assert.ok(
      globalThis.document[Symbol.for("angular-anatomy.identities.v1")]
        .components instanceof WeakMap,
    );
  } finally {
    globalThis.document = previous;
  }
});
test("privacy filtering excludes marked subtrees and attribute secrets", () => {
  const element = {
    closest: () => ({}),
    attributes: [
      { name: "data-token", value: "secret" },
      { name: "type", value: "password" },
    ],
  };
  assert.equal(isPrivate(element), true);
  assert.deepEqual(publicAttributes(element), [
    { name: "type", value: "password" },
  ]);
});
test("resource budgets expand only visual capture", () => {
  assert.equal(discoveryBudget.components, 1800);
  assert.equal(visualBudget(true).items, 2 * visualBudget(false).items);
});
test("DOM traversal addresses light and open-shadow descendants", () => {
  const stack = [];
  pushDescendants(
    stack,
    { children: [{}, {}], shadowRoot: { children: [{}] } },
    "root",
    "parent",
    "20",
  );
  assert.deepEqual(
    stack.map((item) => item.id),
    ["root.1", "root.0", "root.s0"],
  );
  assert.deepEqual(
    stack.map((item) => item.parent),
    ["parent", "parent", "parent"],
  );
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
import {
  validateDetail,
  validateRequest,
  validateSnapshot,
} from "../extension/js/protocol.js";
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
test("protocol rejects malformed requests and unbounded runtime payloads", () => {
  assert.equal(
    validateRequest({ kind: "detail", id: "x", values: true }),
    true,
  );
  assert.equal(
    validateRequest({ kind: "detail", id: "x".repeat(161), values: true }),
    false,
  );
  assert.equal(
    validateRequest({ kind: "highlight", id: "x", durationMs: Infinity }),
    false,
  );
  assert.equal(
    validateSnapshot({
      schema: 1,
      status: "ok",
      version: "x",
      nodes: [],
      scanned: 0,
      truncated: false,
      viewport: { w: 1, h: 1 },
      warnings: [],
      capabilities: {},
    }),
    true,
  );
  assert.equal(
    validateSnapshot({
      schema: 1,
      status: "ok",
      version: "x",
      nodes: Array(2001).fill({}),
      scanned: 0,
      truncated: false,
      viewport: { w: 1, h: 1 },
      warnings: [],
      capabilities: {},
    }),
    false,
  );
  assert.equal(
    validateDetail({
      id: "x",
      name: "X",
      injectors: [],
      signals: { nodes: [], edges: [] },
      warnings: [],
    }),
    true,
  );
  assert.equal(
    validateDetail({
      id: "x",
      name: "X",
      injectors: [],
      signals: {
        nodes: [],
        edges: [{ producer: "x".repeat(161), consumer: "a" }],
      },
      warnings: [],
    }),
    false,
  );
});
