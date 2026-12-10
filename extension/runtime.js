"use strict";
var __AngularAnatomyRuntime = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key2 of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key2) && key2 !== except)
          __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/runtime/entry.ts
  var entry_exports = {};
  __export(entry_exports, {
    run: () => run
  });

  // src/runtime/angular-debug.ts
  function angularDebug() {
    const ng = globalThis.ng;
    const fn = (k) => typeof ng?.[k] === "function";
    const attempt2 = (f, fallback) => {
      try {
        return f();
      } catch {
        return fallback;
      }
    };
    const str = (v) => typeof v === "string" ? v.slice(0, 240) : "";
    const own = (o, k) => attempt2(() => Object.getOwnPropertyDescriptor(o, k)?.value, void 0);
    const name = (v) => attempt2(
      () => typeof v === "string" ? str(v) : typeof v === "function" ? str(v.name) || "(anonymous)" : str(v?.constructor?.name) || "Unknown",
      "Unknown"
    );
    const tokenName = (v) => attempt2(
      () => typeof v === "string" || typeof v === "function" ? name(v) : str(own(v, "_desc")) || str(own(v, "description")) || name(v),
      "Unknown"
    );
    const capabilities = {
      components: fn("getComponent") || fn("probe"),
      legacy: !fn("getComponent") && fn("probe"),
      owner: fn("getOwningComponent"),
      injector: fn("getInjector") || fn("probe"),
      providers: fn("\u0275getInjectorProviders"),
      resolution: fn("\u0275getInjectorResolutionPath"),
      dependencies: fn("\u0275getDependenciesFromInjectable"),
      signalFields: fn("isSignal"),
      signalGraph: fn("\u0275getSignalGraph")
    };
    const component = (el) => attempt2(
      () => fn("getComponent") ? ng.getComponent(el) : fn("probe") ? ng.probe(el)?.componentInstance : null,
      null
    );
    const privateApi = {
      standalone: (instance) => {
        const value = own(own(instance?.constructor, "\u0275cmp"), "standalone");
        return typeof value === "boolean" ? value : null;
      },
      injectorMetadata: (injector) => fn("\u0275getInjectorMetadata") ? attempt2(() => ng.\u0275getInjectorMetadata(injector), null) : null,
      resolutionPath: (injector) => fn("\u0275getInjectorResolutionPath") ? attempt2(() => ng.\u0275getInjectorResolutionPath(injector), null) : null,
      providers: (injector) => fn("\u0275getInjectorProviders") ? attempt2(() => ng.\u0275getInjectorProviders(injector), null) : null,
      dependencies: (injector, constructor) => fn("\u0275getDependenciesFromInjectable") ? attempt2(
        () => ng.\u0275getDependenciesFromInjectable(injector, constructor),
        null
      ) : null,
      signalGraph: (injector) => fn("\u0275getSignalGraph") ? attempt2(() => ng.\u0275getSignalGraph(injector), null) : null
    };
    return {
      ng,
      fn,
      attempt: attempt2,
      str,
      own,
      name,
      tokenName,
      capabilities,
      component,
      privateApi
    };
  }

  // src/runtime/session.ts
  function sessionIdentity() {
    const attempt2 = (f, fallback) => {
      try {
        return f();
      } catch {
        return fallback;
      }
    };
    const own = (o, k) => attempt2(() => Object.getOwnPropertyDescriptor(o, k)?.value, void 0);
    const identityKey = Symbol.for("angular-anatomy.identities.v1");
    let identityState = own(document, identityKey);
    if (!identityState?.components || !identityState?.elements) {
      identityState = {
        components: /* @__PURE__ */ new WeakMap(),
        elements: /* @__PURE__ */ new WeakMap(),
        next: 1
      };
      attempt2(
        () => Object.defineProperty(document, identityKey, { value: identityState }),
        void 0
      );
    }
    const stableId = (value, prefix) => {
      const map = prefix === "cmp" ? identityState?.components : identityState?.elements;
      let valueId = map?.get(value);
      if (!valueId) {
        const next = typeof identityState?.next === "number" ? identityState.next++ : 0;
        valueId = `${prefix}:${next}`;
        map?.set(value, valueId);
      }
      return valueId || `${prefix}:ephemeral`;
    };
    return stableId;
  }

  // src/runtime/privacy.ts
  function isPrivate(element) {
    return element.closest("[data-anatomy-private]") !== null;
  }
  function publicAttributes(element) {
    return Array.from(element.attributes).filter(
      (attribute) => ["role", "type"].includes(attribute.name.toLowerCase())
    ).slice(0, 2).map((attribute) => ({
      name: attribute.name,
      value: attribute.value.toLowerCase() === "password" ? "password" : attribute.value.slice(0, 40)
    }));
  }

  // src/runtime/dom-metadata.ts
  function domInfo(el) {
    const style = getComputedStyle(el);
    const attrs = publicAttributes(el);
    const edge = (prefix) => ["top", "right", "bottom", "left"].map((side) => style.getPropertyValue(`${prefix}-${side}-width`).trim()).join(" ");
    return {
      id: el.id || null,
      classes: Array.from(el.classList).slice(0, 30),
      attributes: attrs,
      likelyComponent: el.localName.includes("-") && attrs.some((attribute) => attribute.name.startsWith("_nghost-")),
      box: {
        margin: ["margin-top", "margin-right", "margin-bottom", "margin-left"].map((property) => style.getPropertyValue(property).trim()).join(" "),
        border: edge("border"),
        padding: [
          "padding-top",
          "padding-right",
          "padding-bottom",
          "padding-left"
        ].map((property) => style.getPropertyValue(property).trim()).join(" "),
        content: `${Math.max(0, el.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) || 0}px \xD7 ${Math.max(0, el.getBoundingClientRect().height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) || 0}px`
      }
    };
  }

  // src/runtime/dom-traversal.ts
  function pushDescendants(stack, element, path, parent, version) {
    for (let index = element.children.length - 1; index >= 0; index--)
      stack.push({
        el: element.children[index],
        id: `${path}.${index}`,
        parent,
        version
      });
    const shadow = element.shadowRoot?.children;
    if (shadow)
      for (let index = shadow.length - 1; index >= 0; index--)
        stack.push({
          el: shadow[index],
          id: `${path}.s${index}`,
          parent,
          version
        });
  }

  // src/runtime/budgets.ts
  var discoveryBudget = {
    elements: 2e4,
    components: 1800,
    fallbackNodes: 700,
    milliseconds: 450
  };
  function visualBudget(expanded) {
    const scale = expanded ? 2 : 1;
    return {
      milliseconds: 650 * scale,
      items: 4500 * scale,
      characters: 17e5 * scale,
      visits: 18e3 * scale
    };
  }

  // src/runtime/discovery.ts
  function discover(debug) {
    const { ng, fn, attempt: attempt2, str, name, capabilities, component, privateApi } = debug;
    const warnings = [];
    const roots = Array.from(document.querySelectorAll("[ng-version]"));
    const versions = [
      ...new Set(
        roots.map((x) => str(x.getAttribute("ng-version"))).filter(Boolean)
      )
    ];
    const version = versions.join(", ") || "unknown";
    const stableId = sessionIdentity();
    const instances = /* @__PURE__ */ new Map();
    const records = [];
    let domFallback = !capabilities.components && roots.length > 0;
    const maxElements = discoveryBudget.elements, maxNodes = domFallback ? discoveryBudget.fallbackNodes : discoveryBudget.components, maxMs = discoveryBudget.milliseconds;
    const start = performance.now();
    let scanned = 0, truncated = false;
    const stack = [];
    if (domFallback) {
      for (let i = roots.length - 1; i >= 0; i--)
        stack.push({
          el: roots[i],
          id: `dom:${i}`,
          parent: null,
          version: str(roots[i].getAttribute("ng-version")) || "unknown"
        });
    } else if (document.documentElement)
      stack.push({
        el: document.documentElement,
        id: "0",
        parent: null,
        version: "unknown"
      });
    while (stack.length) {
      if (scanned >= maxElements || records.length >= maxNodes || performance.now() - start > maxMs) {
        truncated = true;
        break;
      }
      const item = stack.pop();
      const { el, id: pathId } = item;
      scanned++;
      const v = str(el.getAttribute("ng-version")) || item.version;
      let parent = item.parent;
      const privateSubtree = isPrivate(el);
      if (privateSubtree) continue;
      const inst = capabilities.components ? component(el) : null;
      if (domFallback) {
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const visible = r.width > 1 && r.height > 1 && style.display !== "none" && style.visibility !== "hidden";
        if (visible) {
          const node = {
            id: stableId(el, "dom"),
            kind: "dom",
            name: `DOM <${el.localName}>`,
            tag: el.localName,
            version: v,
            parent,
            visualParent: parent,
            depth: 0,
            rect: { x: r.x, y: r.y, w: r.width, h: r.height },
            directives: [],
            strategy: "Unavailable",
            standalone: null,
            dom: domInfo(el)
          };
          records.push({ el, instance: null, node });
          parent = node.id;
        }
      } else if (inst && !instances.has(inst)) {
        const r = el.getBoundingClientRect();
        const md = fn("getDirectiveMetadata") ? attempt2(() => ng.getDirectiveMetadata(inst), null) : null;
        const nodeId = stableId(inst, "cmp");
        const node = {
          id: nodeId,
          kind: "component",
          name: name(inst),
          tag: el.localName,
          version: v,
          parent,
          visualParent: parent,
          depth: 0,
          rect: { x: r.x, y: r.y, w: r.width, h: r.height },
          directives: [],
          strategy: md?.changeDetection === 0 ? "OnPush" : md?.changeDetection === 1 ? Number(v.split(".")[0]) >= 22 ? "Eager" : "Default" : "Unknown",
          standalone: typeof md?.standalone === "boolean" ? md.standalone : privateApi.standalone(inst),
          dom: domInfo(el)
        };
        if (fn("getDirectives"))
          node.directives = attempt2(() => {
            const d = ng.getDirectives(el);
            return Array.isArray(d) ? d.slice(0, 50).filter((x) => x !== inst).map(name) : [];
          }, []);
        records.push({ el, instance: inst, node });
        instances.set(inst, nodeId);
        parent = nodeId;
      }
      pushDescendants(stack, el, pathId, parent, v);
    }
    if (!records.length && roots.length && !domFallback) {
      domFallback = true;
      const deadline = performance.now() + 250;
      const fallbackStack = [];
      for (let i = roots.length - 1; i >= 0; i--)
        fallbackStack.push({
          el: roots[i],
          id: `dom:${i}`,
          parent: null,
          version: str(roots[i].getAttribute("ng-version")) || "unknown"
        });
      while (fallbackStack.length) {
        if (records.length >= 700 || performance.now() > deadline) {
          truncated = true;
          break;
        }
        const item = fallbackStack.pop();
        const { el, id } = item;
        scanned++;
        if (isPrivate(el)) continue;
        const v = str(el.getAttribute("ng-version")) || item.version;
        let parent = item.parent;
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const visible = r.width > 1 && r.height > 1 && style.display !== "none" && style.visibility !== "hidden";
        if (visible) {
          const node = {
            id: stableId(el, "dom"),
            kind: "dom",
            name: `DOM <${el.localName}>`,
            tag: el.localName,
            version: v,
            parent,
            visualParent: parent,
            depth: 0,
            rect: { x: r.x, y: r.y, w: r.width, h: r.height },
            directives: [],
            strategy: "Unavailable",
            standalone: null,
            dom: domInfo(el)
          };
          records.push({ el, instance: null, node });
          parent = node.id;
        }
        pushDescendants(fallbackStack, el, id, parent, v);
      }
    }
    const map = new Map(records.map((r) => [r.node.id, r.node]));
    if (capabilities.owner)
      for (const r of records) {
        const owner = attempt2(() => ng.getOwningComponent(r.el), null);
        const id = instances.get(owner);
        if (id && id !== r.node.id) r.node.parent = id;
      }
    for (const { node } of records) {
      let p = node.parent, d = 0;
      const seen = /* @__PURE__ */ new Set([node.id]);
      while (p && map.has(p) && !seen.has(p) && d < 200) {
        seen.add(p);
        d++;
        p = map.get(p).parent;
      }
      if (p && seen.has(p)) {
        node.parent = node.visualParent;
        warnings.push("A cyclic ownership relationship was ignored.");
      }
      node.depth = d;
    }
    if (truncated) warnings.push("Scan budget reached; results are partial.");
    if (domFallback)
      warnings.push(
        "Angular debug APIs are unavailable. Showing a bounded DOM fallback, not verified Angular components."
      );
    else if (!capabilities.owner)
      warnings.push(
        "Component relationships use DOM ancestry; projected views may differ."
      );
    return {
      records,
      roots,
      versions,
      version,
      capabilities,
      warnings,
      domFallback,
      scanned,
      truncated
    };
  }

  // src/runtime/visual-capture.ts
  var attempt = (run2, fallback) => {
    try {
      return run2();
    } catch {
      return fallback;
    }
  };
  function captureVisual(records, visualBudget2 = "standard") {
    const items = [], notes = [];
    let omitted = 0, truncated = false, bytes = 0, visits = 0;
    const budget = visualBudget2 === "expanded" ? "expanded" : "standard";
    const limits = visualBudget(budget === "expanded");
    const deadline = performance.now() + limits.milliseconds, maxItems = limits.items, maxBytes = limits.characters;
    const viewport = { x: 0, y: 0, w: innerWidth, h: innerHeight };
    const hosts = new Map(records.map((r) => [r.el, r.node.id]));
    const rect = (r) => ({
      x: r.x,
      y: r.y,
      w: r.width,
      h: r.height
    });
    const intersection = (a, b) => {
      const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
      return {
        x,
        y,
        w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x),
        h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y)
      };
    };
    const visible = (r, c) => {
      const i = intersection(r, c);
      return i.w > 0 && i.h > 0;
    };
    const safe = (v) => v.length <= 600 && !/url\s*\(|image-set\s*\(|@import|var\s*\(|[<>]/i.test(v) ? v : "";
    const style = (cs, keys) => {
      const out = {};
      for (const k of keys) {
        const v = safe(cs.getPropertyValue(k));
        if (v) out[k] = v;
      }
      return out;
    };
    const boxKeys = [
      "background-color",
      "background-image",
      "background-size",
      "background-position",
      "background-repeat",
      "border-top-width",
      "border-right-width",
      "border-bottom-width",
      "border-left-width",
      "border-top-style",
      "border-right-style",
      "border-bottom-style",
      "border-left-style",
      "border-top-color",
      "border-right-color",
      "border-bottom-color",
      "border-left-color",
      "border-top-left-radius",
      "border-top-right-radius",
      "border-bottom-left-radius",
      "border-bottom-right-radius",
      "box-shadow"
    ];
    const textKeys = [
      "color",
      "font-family",
      "font-size",
      "font-weight",
      "font-style",
      "font-stretch",
      "letter-spacing",
      "word-spacing",
      "text-decoration-line",
      "text-decoration-color",
      "text-decoration-style",
      "text-shadow",
      "direction",
      "writing-mode",
      "text-transform"
    ];
    const add = (p) => {
      const size = JSON.stringify(p).length;
      if (items.length >= maxItems || bytes + size > maxBytes) {
        truncated = true;
        return;
      }
      bytes += size;
      items.push({ ...p, order: items.length });
    };
    const svgTags = /* @__PURE__ */ new Set([
      "svg",
      "g",
      "path",
      "rect",
      "circle",
      "ellipse",
      "line",
      "polyline",
      "polygon",
      "text",
      "tspan"
    ]);
    const svgAttrs = /* @__PURE__ */ new Set([
      "viewBox",
      "preserveAspectRatio",
      "d",
      "x",
      "y",
      "x1",
      "x2",
      "y1",
      "y2",
      "width",
      "height",
      "cx",
      "cy",
      "r",
      "rx",
      "ry",
      "points",
      "transform",
      "fill-rule",
      "clip-rule",
      "stroke-linecap",
      "stroke-linejoin",
      "stroke-dasharray",
      "stroke-dashoffset",
      "stroke-width",
      "text-anchor",
      "dominant-baseline",
      "font-size",
      "font-family",
      "font-weight",
      "font-style",
      "dx",
      "dy",
      "rotate"
    ]);
    let shapes = 0;
    function shape(e, depth = 0) {
      if (depth > 16 || ++shapes > 2e3 || !svgTags.has(e.localName))
        return void 0;
      const attrs = {};
      for (const a of Array.from(e.attributes))
        if (svgAttrs.has(a.name) && a.value.length <= 12e3 && !/url\s*\(|[<>]/i.test(a.value))
          attrs[a.name] = a.value;
      const cs = getComputedStyle(e);
      for (const k of [
        "fill",
        "stroke",
        "stroke-width",
        "fill-opacity",
        "stroke-opacity",
        "opacity",
        "color",
        "font-size",
        "font-family",
        "font-weight"
      ]) {
        const v = safe(cs.getPropertyValue(k));
        if (v) attrs[k] = v;
      }
      const children = Array.from(e.children).slice(0, 200).map((c) => shape(c, depth + 1)).filter((c) => !!c);
      return {
        tag: e.localName,
        attrs,
        children,
        ...["text", "tspan"].includes(e.localName) ? {
          text: Array.from(e.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent || "").join("").slice(0, 300)
        } : {}
      };
    }
    const image = (e) => attempt(() => {
      const w = e instanceof HTMLImageElement ? e.naturalWidth : e.width, h = e instanceof HTMLImageElement ? e.naturalHeight : e.height;
      if (!w || !h) return void 0;
      const scale = Math.min(1, 900 / w, 900 / h);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return void 0;
      ctx.drawImage(e, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/png");
      return data.length <= 35e4 ? data : void 0;
    }, void 0);
    const range = document.createRange();
    function paintText(node, owner, clip, cs, opacity) {
      const value = node.data;
      if (!value.trim() || value.length > 12e3) {
        if (value.length > 12e3) omitted++;
        return;
      }
      const st = style(cs, textKeys);
      st.opacity = String(opacity);
      const tokens = Array.from(value.matchAll(/\S+|\s+/gu));
      let group;
      const flush = () => {
        if (!group) return;
        const text = value.slice(group.start, group.end).replace(/\s+/g, " ");
        if (text.trim() && visible(group.r, clip))
          add({
            owner,
            kind: "text",
            rect: group.r,
            clip,
            style: st,
            text: text.slice(0, 1500)
          });
        group = void 0;
      };
      for (const token of tokens) {
        if (performance.now() > deadline || truncated) {
          truncated = true;
          break;
        }
        const start = token.index, end = start + token[0].length;
        range.setStart(node, start);
        range.setEnd(node, end);
        const rs = Array.from(range.getClientRects());
        if (rs.length !== 1) {
          flush();
          if (token[0].trim() && rs.length > 1) {
            for (let i = start; i < end; i++) {
              range.setStart(node, i);
              range.setEnd(node, i + 1);
              const r2 = rect(range.getBoundingClientRect());
              if (r2.w && r2.h && visible(r2, clip))
                add({
                  owner,
                  kind: "text",
                  rect: r2,
                  clip,
                  style: st,
                  text: value[i]
                });
              if (truncated || performance.now() > deadline) {
                truncated = true;
                break;
              }
            }
          }
          continue;
        }
        const r = rect(rs[0]);
        if (!r.w || !r.h) continue;
        if (group && Math.abs(group.r.y - r.y) < 1 && Math.abs(group.r.h - r.h) < 2 && Math.abs(group.r.x + group.r.w - r.x) < 4) {
          group.end = end;
          group.r.w = r.x + r.w - group.r.x;
        } else {
          flush();
          group = { start, end, r };
        }
      }
      flush();
    }
    const todo = [
      {
        node: document.body || document.documentElement,
        owner: null,
        clip: viewport,
        opacity: 1,
        depth: 0
      }
    ];
    while (todo.length) {
      if (++visits > limits.visits || performance.now() > deadline || truncated) {
        truncated = true;
        break;
      }
      const entry = todo.pop();
      const { node, clip } = entry;
      let { owner, opacity } = entry;
      if (node.nodeType === Node.TEXT_NODE) {
        if (owner && entry.cs)
          paintText(node, owner, clip, entry.cs, opacity);
        continue;
      }
      if (!(node instanceof Element)) continue;
      const el = node;
      owner = hosts.get(el) || owner;
      if ([
        "script",
        "style",
        "link",
        "meta",
        "noscript",
        "template",
        "iframe",
        "object",
        "embed",
        "video",
        "audio",
        "input",
        "textarea",
        "select"
      ].includes(el.localName) || el.hasAttribute("data-anatomy-private") || el.hasAttribute("contenteditable") && el.getAttribute("contenteditable") !== "false") {
        if (owner) omitted++;
        continue;
      }
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.contentVisibility === "hidden") continue;
      opacity *= Number(cs.opacity) || 0;
      if (opacity <= 0) continue;
      const r = rect(el.getBoundingClientRect()), shown = cs.visibility === "visible";
      let childClip = clip;
      if (/hidden|clip|scroll|auto/.test(cs.overflowX + " " + cs.overflowY) && r.w && r.h) {
        const client = {
          x: r.x + el.clientLeft,
          y: r.y + el.clientTop,
          w: el.clientWidth,
          h: el.clientHeight
        };
        childClip = intersection(clip, {
          x: /hidden|clip|scroll|auto/.test(cs.overflowX) ? client.x : clip.x,
          y: /hidden|clip|scroll|auto/.test(cs.overflowY) ? client.y : clip.y,
          w: /hidden|clip|scroll|auto/.test(cs.overflowX) ? client.w : clip.w,
          h: /hidden|clip|scroll|auto/.test(cs.overflowY) ? client.h : clip.h
        });
      }
      if (owner && shown && visible(r, clip)) {
        if (el !== document.body && el !== document.documentElement && r.w >= 2 && r.h >= 2)
          add({
            owner,
            kind: "frame",
            rect: r,
            clip,
            style: {},
            depth: entry.depth
          });
        const st = style(cs, boxKeys);
        st.opacity = String(opacity);
        if (cs.backgroundColor !== "rgba(0, 0, 0, 0)" || cs.backgroundImage !== "none" || cs.boxShadow !== "none" || [
          cs.borderTopWidth,
          cs.borderRightWidth,
          cs.borderBottomWidth,
          cs.borderLeftWidth
        ].some((v) => parseFloat(v) > 0))
          add({ owner, kind: "box", rect: r, clip, style: st });
        if (el instanceof SVGSVGElement) {
          const tree = shape(el);
          if (tree)
            add({
              owner,
              kind: "svg",
              rect: r,
              clip,
              style: { opacity: String(opacity) },
              svg: tree
            });
          else omitted++;
          continue;
        }
        if (el instanceof HTMLImageElement || el instanceof HTMLCanvasElement) {
          const data = image(el);
          if (data)
            add({
              owner,
              kind: "image",
              rect: r,
              clip,
              style: {
                "object-fit": safe(cs.objectFit),
                "object-position": safe(cs.objectPosition),
                opacity: String(opacity),
                "border-radius": safe(cs.borderRadius)
              },
              image: data
            });
          else omitted++;
          continue;
        }
        if (cs.backgroundImage !== "none" && !st["background-image"]) omitted++;
        for (const pseudo of ["::before", "::after"]) {
          const pc = getComputedStyle(el, pseudo);
          if (pc.content !== "none" && pc.content !== "normal") omitted++;
        }
      }
      if (childClip.w <= 0 || childClip.h <= 0) continue;
      const assigned = el instanceof HTMLSlotElement ? el.assignedNodes({ flatten: true }) : [];
      const children = el.shadowRoot ? Array.from(el.shadowRoot.childNodes) : assigned.length ? assigned : Array.from(el.childNodes);
      for (let i = children.length - 1; i >= 0; i--) {
        const child = children[i];
        todo.push({
          node: child,
          owner,
          clip: childClip,
          opacity,
          depth: entry.depth + 1,
          cs: shown ? cs : void 0
        });
      }
    }
    if (truncated)
      notes.push(
        `Visual capture ${budget} budget reached; some content is missing.`
      );
    if (omitted)
      notes.push(`${omitted} unsupported or private visual elements omitted.`);
    const bg = getComputedStyle(
      document.body || document.documentElement
    ).backgroundColor;
    const html = getComputedStyle(document.documentElement).backgroundColor;
    return {
      items,
      background: bg === "rgba(0, 0, 0, 0)" ? html === "rgba(0, 0, 0, 0)" ? "rgb(255, 255, 255)" : html : bg,
      truncated,
      omitted,
      notes,
      budget
    };
  }

  // src/runtime/snapshot.ts
  function snapshot(request, discovery) {
    const {
      records,
      roots,
      versions,
      version,
      capabilities,
      warnings,
      domFallback,
      scanned,
      truncated
    } = discovery;
    const status = records.length && !domFallback ? "ok" : roots.length || capabilities.components ? "limited" : "not-angular";
    if (status === "limited" && !domFallback)
      warnings.push(
        "No inspectable components. Use a development build with debug APIs enabled."
      );
    const reply = {
      schema: 1,
      status,
      version,
      versions,
      capabilities,
      nodes: records.map((r) => r.node),
      scanned,
      truncated,
      viewport: { w: innerWidth, h: innerHeight },
      warnings: [...new Set(warnings)]
    };
    if (request.visual !== false && records.length)
      reply.visual = captureVisual(records, request.visualBudget);
    return reply;
  }

  // src/runtime/dependency-injection.ts
  function inspectInjection(selected, result, debug) {
    const { ng, fn, attempt: attempt2, str, name, tokenName, capabilities, privateApi } = debug;
    const inst = selected.instance, el = selected.el;
    const injector = attempt2(
      () => fn("getInjector") ? ng.getInjector(el) : fn("probe") ? ng.probe(el)?.injector : null,
      null
    );
    const injectors = /* @__PURE__ */ new Map();
    const sources = /* @__PURE__ */ new Map();
    const identities = /* @__PURE__ */ new WeakMap();
    let identitiesCounter = 0;
    const metadata = privateApi.injectorMetadata;
    const findInjector = (inj) => {
      if (!inj) return null;
      const md = metadata(inj);
      return injectors.get(inj) || (md?.type === "element" && md.source ? sources.get(md.source) : void 0) || null;
    };
    if (injector) {
      let path = privateApi.resolutionPath(injector);
      if (!Array.isArray(path) || !path.length) {
        path = [injector];
        if (capabilities.resolution)
          result.warnings.push(
            "Injector resolution path unavailable for this component."
          );
      }
      for (const inj of path.slice(0, 100)) {
        if (!inj || findInjector(inj)) continue;
        const md = metadata(inj);
        const id = `i${result.injectors.length}`;
        injectors.set(inj, id);
        if (md?.type === "element" && md.source) sources.set(md.source, id);
        const raw = privateApi.providers(inj);
        const entry = {
          id,
          kind: str(md?.type) || "unknown",
          name: typeof md?.source === "string" ? str(md.source) : md?.source instanceof Element ? md.source.localName : name(inj),
          providers: Array.isArray(raw) ? raw.slice(0, 200).map((p) => ({
            name: tokenName(p?.token ?? p),
            kind: p?.isViewProvider ? "view provider" : p?.provider?.useFactory ? "factory" : p?.provider?.useValue !== void 0 ? "value" : p?.provider?.useExisting ? "alias" : "provider",
            multi: typeof p?.provider?.multi === "boolean" ? p.provider.multi : null
          })) : null
        };
        result.injectors.push(entry);
      }
      if (capabilities.dependencies) {
        const raw = privateApi.dependencies(injector, inst.constructor);
        if (Array.isArray(raw?.dependencies))
          result.dependencies = raw.dependencies.slice(0, 300).map((d) => {
            const flags = d?.flags;
            const flagNames = typeof flags === "number" ? [
              [1, "Host"],
              [2, "Self"],
              [4, "SkipSelf"],
              [8, "Optional"]
            ].filter(([bit]) => !!(flags & Number(bit))).map(([, label]) => String(label)) : flags && typeof flags === "object" ? Object.keys(flags).filter((k) => flags[k] === true) : [];
            const val = d?.value;
            let instanceId = null;
            if (val !== null && (typeof val === "object" || typeof val === "function")) {
              instanceId = identities.get(val) || `v${identitiesCounter++}`;
              identities.set(val, instanceId);
            }
            return {
              name: tokenName(d?.token),
              flags: flagNames,
              injectorId: findInjector(d?.providedIn ?? d?.injector),
              instanceId
            };
          });
      }
    }
    return injector;
  }

  // src/runtime/signals.ts
  function inspectSignals(request, selected, injector, result, debug) {
    const { ng, attempt: attempt2, str, own, capabilities, privateApi } = debug;
    const inst = selected.instance;
    function primitive(v) {
      if (!request || request.kind !== "detail" || !request.values)
        return void 0;
      if (v === null) return "null";
      if (v === void 0) return "undefined";
      if (typeof v === "string") return v.slice(0, 120);
      if (["number", "boolean", "bigint"].includes(typeof v)) return String(v);
      return void 0;
    }
    if (injector && capabilities.signalGraph) {
      const raw = privateApi.signalGraph(injector);
      if (Array.isArray(raw?.nodes) && Array.isArray(raw?.edges)) {
        const nodes = raw.nodes.slice(0, 400).map((n, i) => ({
          id: `s${i}`,
          name: str(n?.debugName) || str(n?.label) || str(n?.name) || `${str(n?.kind) || "reactive"} ${i + 1}`,
          kind: str(n?.kind) || "unknown",
          ...request.values && primitive(n?.value) !== void 0 ? { value: primitive(n?.value) } : {}
        }));
        const edges = raw.edges.slice(0, 1600).filter(
          (e) => Number.isInteger(e?.producer) && Number.isInteger(e?.consumer) && e.producer >= 0 && e.consumer >= 0 && e.producer < nodes.length && e.consumer < nodes.length
        ).map((e) => ({
          producer: `s${e.producer}`,
          consumer: `s${e.consumer}`
        }));
        result.signals = {
          mode: "graph",
          nodes,
          edges,
          note: raw.nodes.length > 400 || raw.edges.length > 1600 ? "Angular debug graph; truncated to safety budget." : "Angular runtime debug graph. Edges point from producer to consumer."
        };
        return;
      }
      result.warnings.push(
        "Signal graph API returned no compatible graph; trying field discovery."
      );
    }
    const major = Number(selected.node.version.split(".")[0]);
    if (capabilities.signalFields || major >= 16) {
      const nodes = [];
      for (const key2 of attempt2(
        () => Object.getOwnPropertyNames(inst).slice(0, 500),
        []
      )) {
        const v = own(inst, key2);
        if (typeof v !== "function") continue;
        const symbol = attempt2(
          () => Object.getOwnPropertySymbols(v).find(
            (s) => s.description === "SIGNAL"
          ),
          void 0
        );
        if (!(capabilities.signalFields ? attempt2(() => ng.isSignal(v), false) : !!symbol))
          continue;
        const internal = symbol ? own(v, symbol) : void 0;
        nodes.push({
          id: `s${nodes.length}`,
          name: str(key2),
          kind: str(own(internal, "kind")) || (typeof own(v, "set") === "function" ? "signal" : "signal (read-only)"),
          ...request.values && internal && primitive(own(internal, "value")) !== void 0 ? { value: primitive(own(internal, "value")) } : {}
        });
        if (nodes.length >= 400) break;
      }
      result.signals = {
        mode: "fields",
        nodes,
        edges: [],
        note: "Own signal fields only. No inferred dependency edges, effects or getter execution."
      };
    }
  }

  // src/runtime/detail.ts
  function inspectDetail(request, selected, debug) {
    const result = {
      id: request.id,
      name: selected?.node.name || "Component no longer available",
      injectors: [],
      dependencies: null,
      signals: {
        mode: "unavailable",
        nodes: [],
        edges: [],
        note: "Signal inspection unavailable."
      },
      warnings: []
    };
    if (!selected) {
      result.warnings.push(
        "Refresh the component tree; the selected DOM path changed."
      );
      return result;
    }
    if (selected.node.kind === "dom") {
      result.warnings.push(
        "This is a DOM fallback node. Angular component, injector and signal metadata are unavailable in this production build."
      );
      return result;
    }
    const injector = inspectInjection(selected, result, debug);
    inspectSignals(request, selected, injector, result, debug);
    return result;
  }

  // src/runtime/interactions.ts
  function interact(request, records) {
    const own = (o, k) => {
      try {
        return Object.getOwnPropertyDescriptor(o, k)?.value;
      } catch {
        return void 0;
      }
    };
    const interactionStore = document.documentElement;
    const pickerKey = "__angularAnatomyPickerState__";
    const clamp = (value, fallback, min, max) => typeof value === "number" && Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
    const overlay = (rect) => {
      const node = document.createElement("div"), size = rect;
      const width = size.width ?? size.w ?? 0, height = size.height ?? size.h ?? 0;
      node.setAttribute("aria-hidden", "true");
      node.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;left:${Math.round(rect.x)}px;top:${Math.round(rect.y)}px;width:${Math.max(0, Math.round(width))}px;height:${Math.max(0, Math.round(height))}px;border:2px solid #8ab4f8;background:rgba(138,180,248,.12);box-shadow:0 0 0 1px rgba(0,0,0,.55);`;
      document.documentElement.append(node);
      return node;
    };
    const componentAt = (target) => {
      if (!(target instanceof Element)) return void 0;
      let match;
      for (const record of records)
        if (record.el === target || record.el.contains(target)) {
          if (!match || record.node.depth >= match.node.depth) match = record;
        }
      return match;
    };
    if (request.kind === "highlight") {
      const target = records.find((record) => record.node.id === request.id);
      if (!target) return { highlighted: false };
      const marker = overlay(target.el.getBoundingClientRect()), duration = clamp(request.durationMs, 1200, 250, 5e3);
      setTimeout(() => marker.remove(), duration);
      return { highlighted: true };
    }
    if (request.kind === "pick-cancel") {
      const state = own(interactionStore, pickerKey);
      if (state?.finish) state.finish("cancelled");
      return { picking: "cancelled" };
    }
    if (request.kind === "pick-result") {
      const state = own(interactionStore, pickerKey);
      if (!state) return { picking: "cancelled" };
      if (state.status === "active") return { picking: "active" };
      const target = state.target;
      const found = target ? records.find((record) => record.el === target) : void 0;
      delete interactionStore[pickerKey];
      return found || state.id ? { picking: "selected", id: found?.node.id || state.id } : { picking: "cancelled" };
    }
    if (request.kind === "pick-start") {
      const previous = own(interactionStore, pickerKey);
      if (previous?.finish) previous.finish("cancelled");
      const marker = overlay({ x: 0, y: 0, w: 0, h: 0 }), state = {
        status: "active",
        target: null,
        marker,
        finish: void 0,
        timer: 0
      };
      const update = (event) => {
        const match = componentAt(event.target);
        if (!match) {
          marker.style.display = "none";
          return;
        }
        const rect = match.el.getBoundingClientRect();
        marker.style.display = "block";
        marker.style.left = `${Math.round(rect.x)}px`;
        marker.style.top = `${Math.round(rect.y)}px`;
        marker.style.width = `${Math.max(0, Math.round(rect.width))}px`;
        marker.style.height = `${Math.max(0, Math.round(rect.height))}px`;
      };
      const complete = (event) => {
        const match = componentAt(event.target);
        if (!match) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        state.target = match.el;
        state.id = match.node.id;
        state.finish("selected");
      };
      const escape = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          state.finish("cancelled");
        }
      };
      state.finish = (status) => {
        if (state.status !== "active") return;
        state.status = status;
        clearTimeout(state.timer);
        document.removeEventListener("pointermove", update, true);
        document.removeEventListener("click", complete, true);
        document.removeEventListener("keydown", escape, true);
        marker.remove();
        if (status === "cancelled") delete interactionStore[pickerKey];
      };
      state.timer = setTimeout(
        () => state.finish("cancelled"),
        clamp(request.timeoutMs, 15e3, 1e3, 3e4)
      );
      interactionStore[pickerKey] = state;
      document.addEventListener("pointermove", update, true);
      document.addEventListener("click", complete, true);
      document.addEventListener("keydown", escape, true);
      return { picking: "active" };
    }
    throw new Error("Unknown interaction request");
  }

  // src/runtime/mutation-observer.ts
  var key = Symbol.for("angular-anatomy.watch.v1");
  function dispatchWatch(request) {
    if (!request.kind.startsWith("watch-")) return void 0;
    const root = document.documentElement;
    if (request.kind === "watch-stop") {
      root[key]?.observer.disconnect();
      delete root[key];
      return { watching: false, revision: 0 };
    }
    if (request.kind === "watch-result")
      return { watching: !!root[key], revision: root[key]?.revision || 0 };
    if (root[key]) return { watching: true, revision: root[key].revision };
    const state = {
      revision: 0,
      observer: void 0
    };
    state.observer = new MutationObserver((changes) => {
      if (changes.some(
        (change) => change.type === "childList" || change.type === "attributes"
      ))
        state.revision++;
    });
    state.observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class", "style", "hidden", "open", "aria-expanded"]
    });
    root[key] = state;
    return { watching: true, revision: 0 };
  }

  // src/collector.ts
  function collect(request) {
    if (!request || typeof request !== "object" || request.schema !== 1)
      throw new Error("Invalid inspection request.");
    const watch = dispatchWatch(request);
    if (watch) return watch;
    if (request.kind === "pick-cancel" || request.kind === "pick-result")
      return interact(request, []);
    const debug = angularDebug();
    const discovery = discover(debug);
    if (request.kind === "snapshot") return snapshot(request, discovery);
    if (request.kind === "highlight" || request.kind === "pick-start")
      return interact(request, discovery.records);
    if (request.kind === "watch-start" || request.kind === "watch-result" || request.kind === "watch-stop")
      throw new Error("Watch request was not handled.");
    const selected = discovery.records.find(
      (record) => record.node.id === request.id
    );
    if (request.kind === "reveal") {
      selected?.el.scrollIntoView({
        block: "center",
        inline: "nearest",
        behavior: "instant"
      });
      return { revealed: !!selected };
    }
    return inspectDetail(request, selected, debug);
  }

  // src/runtime/entry.ts
  function run(request) {
    return collect(request);
  }
  return __toCommonJS(entry_exports);
})();
