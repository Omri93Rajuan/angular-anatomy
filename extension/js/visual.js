import { graphLayout, } from "./rendering/graph.js";
export { graphLayout } from "./rendering/graph.js";
const palette = [
    "#ff568c",
    "#7b9dff",
    "#39c4b3",
    "#e5ad62",
    "#bd8cfa",
    "#70b8df",
];
export const element = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined)
        n.textContent = text;
    if (cls)
        n.className = cls;
    return n;
};
export function branch(nodes, id) {
    const children = new Map();
    for (const n of nodes)
        if (n.parent) {
            const list = children.get(n.parent) || [];
            list.push(n.id);
            children.set(n.parent, list);
        }
    const set = new Set(), todo = [id];
    while (todo.length) {
        const x = todo.pop();
        if (set.has(x))
            continue;
        set.add(x);
        todo.push(...(children.get(x) || []));
    }
    return set;
}
export class Scene {
    host;
    stage = null;
    pitch = -12;
    yaw = 32;
    zoom = 0.9;
    separation = 60;
    depthStep = 60;
    frameStep = 3;
    sceneWidth = 1;
    sceneHeight = 1;
    maxDepth = 0;
    autoDepth = true;
    fit = 1;
    drag = null;
    suppressClick = false;
    front = false;
    labelMode = "focus";
    wrappers = false;
    hovered = null;
    panX = 0;
    panY = 0;
    constructor(host) {
        this.host = host;
        host.addEventListener("pointerdown", (e) => {
            if (!this.stage || e.button !== 0)
                return;
            this.suppressClick = false;
            this.drag = {
                x: e.clientX,
                y: e.clientY,
                pitch: this.pitch,
                yaw: this.yaw,
                moved: false,
                pan: e.shiftKey,
                px: this.panX,
                py: this.panY,
            };
        });
        host.addEventListener("pointermove", (e) => {
            if (!this.drag)
                return;
            const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
            if (Math.abs(dx) + Math.abs(dy) > 4) {
                this.drag.moved = true;
                this.suppressClick = true;
                try {
                    host.setPointerCapture(e.pointerId);
                }
                catch { }
            }
            if (this.drag.moved) {
                if (this.drag.pan) {
                    this.panX = this.drag.px + dx;
                    this.panY = this.drag.py + dy;
                }
                else {
                    this.yaw = this.drag.yaw + dx * 0.35;
                    this.pitch = Math.max(-80, Math.min(80, this.drag.pitch - dy * 0.35));
                }
                this.transform();
            }
        });
        for (const evt of ["pointerup", "pointercancel", "pointerleave"])
            host.addEventListener(evt, () => {
                this.drag = null;
            });
        host.addEventListener("wheel", (e) => {
            if (!this.stage)
                return;
            e.preventDefault();
            this.zoom = Math.max(0.2, Math.min(3, this.zoom * Math.exp(-e.deltaY * 0.0015)));
            this.transform();
            host.dispatchEvent(new CustomEvent("scenezoom", { detail: Math.round(this.zoom * 100) }));
        }, { passive: false });
        host.addEventListener("keydown", (e) => {
            if (!this.stage ||
                !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
                return;
            e.preventDefault();
            if (e.key === "ArrowLeft")
                this.yaw -= 8;
            if (e.key === "ArrowRight")
                this.yaw += 8;
            if (e.key === "ArrowUp")
                this.pitch = Math.min(80, this.pitch + 8);
            if (e.key === "ArrowDown")
                this.pitch = Math.max(-80, this.pitch - 8);
            this.transform();
        });
        new ResizeObserver(() => this.transform()).observe(host);
    }
    clear() {
        this.stage = null;
        this.host.classList.remove("scene-view");
    }
    reset() {
        this.pitch = -12;
        this.yaw = 32;
        this.panX = 0;
        this.panY = 0;
        this.transform();
    }
    setFront(front) {
        this.front = front;
        this.transform();
    }
    setLabels(mode) {
        this.labelMode = mode;
    }
    setWrappers(wrappers) {
        this.wrappers = wrappers;
    }
    setHovered(id) {
        this.hovered = id;
        if (!this.stage)
            return;
        for (const layer of this.stage.querySelectorAll(".layer"))
            layer
                .querySelector(".plane")
                ?.classList.toggle("hovered", layer.dataset.owner === id);
    }
    setAutoDepth(autoDepth) {
        this.autoDepth = autoDepth;
        this.updateDepthStep();
        this.transform();
    }
    settings(zoom, spread) {
        this.zoom = zoom / 100;
        this.separation = spread;
        this.updateDepthStep();
        this.transform();
    }
    updateDepthStep() {
        this.depthStep = this.autoDepth
            ? Math.max(18, Math.min(100, Math.round((Math.min(this.sceneWidth, this.sceneHeight) * 0.75) /
                Math.max(3, this.maxDepth + 2))))
            : this.separation;
        this.frameStep = this.autoDepth
            ? Math.max(1, Math.min(5, Math.round(this.depthStep / 18)))
            : 3;
    }
    transform() {
        if (!this.stage)
            return;
        const scale = Math.max(0.05, Math.min((this.host.clientWidth - 32) / this.stage.offsetWidth, (this.host.clientHeight - 32) / this.stage.offsetHeight, 1)) * this.zoom;
        this.fit = scale;
        this.stage.style.transform = `translate(calc(-50% + ${this.panX}px),calc(-50% + ${this.panY}px)) scale(${this.fit}) rotateX(${this.front ? 0 : this.pitch}deg) rotateY(${this.front ? 0 : this.yaw}deg)`;
        for (const el of this.stage.children) {
            const depth = Number(el.dataset.depth || 0);
            el.style.transform = `translateZ(${this.front ? 0 : depth * this.depthStep}px)`;
        }
    }
    render(s, nodes, selected, changed, onPick, onHover) {
        this.host.replaceChildren();
        this.host.classList.add("scene-view");
        const paintBounds = new Map();
        for (const p of s.visual?.items || []) {
            const r = p.rect;
            if (!r ||
                ![r.x, r.y, r.w, r.h].every(Number.isFinite) ||
                r.w <= 0 ||
                r.h <= 0)
                continue;
            const b = paintBounds.get(p.owner);
            if (!b)
                paintBounds.set(p.owner, { ...r });
            else {
                const x = Math.min(b.x, r.x), y = Math.min(b.y, r.y);
                paintBounds.set(p.owner, {
                    x,
                    y,
                    w: Math.max(b.x + b.w, r.x + r.w) - x,
                    h: Math.max(b.y + b.h, r.y + r.h) - y,
                });
            }
        }
        const drawable = nodes
            .map((n) => n.rect.w > 0 && n.rect.h > 0
            ? n
            : paintBounds.has(n.id)
                ? { ...n, rect: paintBounds.get(n.id) }
                : n)
            .filter((n) => [n.rect.x, n.rect.y, n.rect.w, n.rect.h].every(Number.isFinite) &&
            n.rect.w > 0 &&
            n.rect.h > 0);
        if (!drawable.length) {
            this.stage = null;
            this.host.append(element("div", "No visible host rectangles. Select a component in the tree.", "empty"));
            return 0;
        }
        // Bound the geometry so one off-screen element cannot collapse the entire visualization.
        const visible = drawable.filter((n) => n.rect.x + n.rect.w >= 0 &&
            n.rect.y + n.rect.h >= 0 &&
            n.rect.x <= s.viewport.w &&
            n.rect.y <= s.viewport.h);
        const sceneNodes = visible.length ? visible : drawable.slice(0, 1);
        const x0 = visible.length ? 0 : sceneNodes[0].rect.x, y0 = visible.length ? 0 : sceneNodes[0].rect.y;
        const w = visible.length
            ? Math.max(1, s.viewport.w)
            : Math.max(1, sceneNodes[0].rect.w), h = visible.length
            ? Math.max(1, s.viewport.h)
            : Math.max(1, sceneNodes[0].rect.h);
        this.maxDepth = Math.max(0, ...sceneNodes.map((n) => Math.min(n.depth, 30)));
        this.sceneWidth = w;
        this.sceneHeight = h;
        this.updateDepthStep();
        const unit = Math.min(1, 900 / w, 650 / h);
        const stage = element("div", undefined, "stage");
        stage.style.width = `${w * unit}px`;
        stage.style.height = `${h * unit}px`;
        this.stage = stage;
        this.host.append(stage);
        const paint = s.visual?.items || [];
        const byOwner = new Map();
        for (const p of paint) {
            const list = byOwner.get(p.owner) || [];
            list.push(p);
            byOwner.set(p.owner, list);
        }
        stage.classList.toggle("painted", !!s.visual);
        stage.classList.add(`labels-${this.labelMode}`);
        const byId = new Map(sceneNodes.map((node) => [node.id, node]));
        const ancestors = new Set();
        let ancestor = selected ? byId.get(selected)?.parent : null;
        while (ancestor && !ancestors.has(ancestor)) {
            ancestors.add(ancestor);
            ancestor = byId.get(ancestor)?.parent || null;
        }
        if (s.visual) {
            const backdrop = element("div", undefined, "scene-backdrop");
            if (safePaintValue(s.visual.background))
                backdrop.style.backgroundColor = s.visual.background;
            stage.append(backdrop);
        }
        for (const n of sceneNodes.slice(0, 700)) {
            const r = n.rect;
            const left = Math.max(x0, r.x), top = Math.max(y0, r.y), right = Math.min(x0 + w, r.x + r.w), bottom = Math.min(y0 + h, r.y + r.h);
            const layer = element("div", undefined, "layer");
            layer.dataset.depth = String(Math.min(n.depth, 30));
            layer.dataset.owner = n.id;
            const surface = element("div", undefined, "paint-surface");
            surface.style.width = `${w}px`;
            surface.style.height = `${h}px`;
            surface.style.transform = `scale(${unit})`;
            for (const p of byOwner.get(n.id) || []) {
                if (p.kind === "frame" && !this.wrappers)
                    continue;
                const item = paintElement(p, x0, y0, this.frameStep);
                if (item)
                    surface.append(item);
            }
            layer.append(surface);
            const b = element("button", undefined, `plane${n.id === selected ? " selected" : ""}${n.id === this.hovered ? " hovered" : ""}${changed.has(n.id) ? " changed" : ""}`);
            b.type = "button";
            b.title = `${n.name} · ${Math.round(r.w)} × ${Math.round(r.h)}`;
            b.setAttribute("aria-label", n.name);
            b.style.left = `${(left - x0) * unit}px`;
            b.style.top = `${(top - y0) * unit}px`;
            b.style.width = `${Math.max(1, (right - left) * unit)}px`;
            b.style.height = `${Math.max(1, (bottom - top) * unit)}px`;
            b.style.setProperty("--plane", palette[n.depth % palette.length]);
            if (n.id === selected || ancestors.has(n.id))
                b.classList.add("label-focus");
            b.append(element("span", n.name, "plane-label"));
            b.addEventListener("click", (e) => {
                if (!this.suppressClick || e.detail === 0)
                    onPick(n.id);
                this.suppressClick = false;
            });
            layer.addEventListener("pointerenter", () => onHover(n.id));
            layer.addEventListener("pointerleave", () => onHover(null));
            layer.append(b);
            stage.append(layer);
        }
        this.transform();
        stage.classList.toggle("scene-has-selection", !!selected);
        if (this.labelMode === "all") {
            const placed = [];
            const labels = [
                ...stage.querySelectorAll(".plane-label"),
            ].sort((a, b) => {
                const score = (label) => {
                    const plane = label.parentElement;
                    if (plane.classList.contains("selected"))
                        return 0;
                    if (plane.classList.contains("label-focus"))
                        return 1;
                    return Number(plane.parentElement?.dataset.depth || 0) + 2;
                };
                return score(a) - score(b);
            });
            for (const label of labels) {
                const rect = label.getBoundingClientRect();
                const overlaps = placed.some((other) => rect.left < other.right &&
                    rect.right > other.left &&
                    rect.top < other.bottom &&
                    rect.bottom > other.top);
                label.classList.toggle("label-hidden", overlaps);
                if (!overlaps)
                    placed.push(rect);
            }
        }
        return stage.querySelectorAll(".plane").length;
    }
}
// Only a narrowly defined paint vocabulary is accepted from the inspected page.
const paintKeys = new Set([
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
    "box-shadow",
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
    "text-transform",
    "opacity",
    "object-fit",
    "object-position",
    "border-radius",
]);
export function safePaintValue(v) {
    return (typeof v === "string" &&
        v.length <= 600 &&
        !/url\s*\(|image-set\s*\(|@import|var\s*\(|[<>\\]/i.test(v));
}
const allowedTags = new Set([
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
    "tspan",
]);
const allowedAttrs = new Set([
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
    "rotate",
    "fill",
    "stroke",
    "fill-opacity",
    "stroke-opacity",
    "opacity",
    "color",
]);
function safeShape(shape, depth = 0, budget = { left: 2000 }) {
    if (!shape || !allowedTags.has(shape.tag) || depth > 16 || --budget.left < 0)
        return null;
    const node = document.createElementNS("http://www.w3.org/2000/svg", shape.tag);
    for (const [k, v] of Object.entries(shape.attrs || {}))
        if (allowedAttrs.has(k) &&
            typeof v === "string" &&
            v.length <= 12000 &&
            !/url\s*\(|[<>\\]/i.test(v))
            node.setAttribute(k, v);
    if (typeof shape.text === "string" && ["text", "tspan"].includes(shape.tag))
        node.textContent = shape.text.slice(0, 300);
    for (const c of (Array.isArray(shape.children) ? shape.children : []).slice(0, 200)) {
        const n = safeShape(c, depth + 1, budget);
        if (n)
            node.append(n);
    }
    return node;
}
function paintElement(p, x0, y0, frameStep) {
    const r = p.rect, c = p.clip;
    if (!r ||
        !c ||
        ![r.x, r.y, r.w, r.h, c.x, c.y, c.w, c.h].every(Number.isFinite) ||
        r.w <= 0 ||
        r.h <= 0)
        return null;
    const wrap = element("div", undefined, "paint-fragment");
    wrap.dataset.kind = p.kind;
    wrap.style.left = `${r.x - x0}px`;
    wrap.style.top = `${r.y - y0}px`;
    wrap.style.width = `${r.w}px`;
    wrap.style.height = `${r.h}px`;
    const inset = [
        Math.max(0, c.y - r.y),
        Math.max(0, r.x + r.w - c.x - c.w),
        Math.max(0, r.y + r.h - c.y - c.h),
        Math.max(0, c.x - r.x),
    ];
    if (inset.some((v) => v > 0))
        wrap.style.clipPath = `inset(${inset.map((v) => `${v}px`).join(" ")})`;
    let target = wrap;
    if (p.kind === "text") {
        target = element("span", typeof p.text === "string" ? p.text.slice(0, 1500) : "", "paint-text");
        wrap.append(target);
        target.style.lineHeight = `${r.h}px`;
    }
    else if (p.kind === "image") {
        if (typeof p.image !== "string" ||
            p.image.length > 350000 ||
            !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(p.image))
            return null;
        const img = element("img");
        img.src = p.image;
        img.alt = "";
        img.draggable = false;
        wrap.append(img);
        target = img;
    }
    else if (p.kind === "svg") {
        if (!p.svg || p.svg.tag !== "svg")
            return null;
        const svg = safeShape(p.svg);
        if (!svg)
            return null;
        svg.setAttribute("width", "100%");
        svg.setAttribute("height", "100%");
        wrap.append(svg);
    }
    else if (p.kind === "frame") {
        wrap.classList.add("paint-frame");
        wrap.style.transform = `translateZ(${Math.min(48, Math.max(0, p.depth || 0) * frameStep)}px)`;
    }
    else if (p.kind !== "box")
        return null;
    for (const [k, v] of Object.entries(p.style || {}))
        if (paintKeys.has(k) && safePaintValue(v))
            target.style.setProperty(k, v);
    return wrap;
}
/*
function removedGraphLayout(
  nodes: GraphNode[],
  edges: GraphEdge[],
): Map<string, { x: number; y: number }> {
  const ids = new Set(nodes.map((n) => n.id)),
    incoming = new Map(nodes.map((n) => [n.id, 0])),
    out = new Map<string, string[]>(),
    rank = new Map(nodes.map((n) => [n.id, 0]));
  for (const e of edges) {
    if (
      !ids.has(e.producer) ||
      !ids.has(e.consumer) ||
      e.producer === e.consumer
    )
      continue;
    incoming.set(e.consumer, incoming.get(e.consumer)! + 1);
    const l = out.get(e.producer) || [];
    l.push(e.consumer);
    out.set(e.producer, l);
  }
  const queue = nodes.filter((n) => !incoming.get(n.id)).map((n) => n.id);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]!;
    for (const c of out.get(id) || []) {
      rank.set(c, Math.min(12, Math.max(rank.get(c)!, rank.get(id)! + 1)));
      incoming.set(c, incoming.get(c)! - 1);
      if (incoming.get(c) === 0) queue.push(c);
    }
  }
  // Cycles remain visible in the fallback column; no recursive layout.
  const rows = new Map<number, number>(),
    positions = new Map<string, { x: number; y: number }>();
  for (const n of nodes) {
    const r = rank.get(n.id) || 0;
    const y = rows.get(r) || 0;
    rows.set(r, y + 1);
    positions.set(n.id, { x: 24 + r * 212, y: 24 + y * 76 });
  }
  return positions;
}*/
const ns = "http://www.w3.org/2000/svg";
function svg(tag, attrs) {
    const n = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs))
        n.setAttribute(k, String(v));
    return n;
}
export function renderGraph(host, nodes, edges, onSelect) {
    host.replaceChildren();
    if (!nodes.length) {
        host.append(element("div", "No nodes available for this component.", "empty"));
        return;
    }
    const p = graphLayout(nodes, edges), coords = [...p.values()];
    const w = Math.max(320, ...coords.map((v) => v.x + 195)), h = Math.max(220, ...coords.map((v) => v.y + 76));
    const root = svg("svg", {
        width: w,
        height: h,
        viewBox: `0 0 ${w} ${h}`,
        class: "graph",
        role: "img",
        "aria-label": "Dependency graph",
    });
    const defs = svg("defs", {}), marker = svg("marker", {
        id: "arrow",
        markerWidth: 7,
        markerHeight: 7,
        refX: 6,
        refY: 3,
        orient: "auto",
    });
    marker.append(svg("path", { d: "M0 0 L6 3 L0 6", style: "fill:#73819c;stroke:none" }));
    defs.append(marker);
    root.append(defs);
    for (const e of edges) {
        const a = p.get(e.producer), b = p.get(e.consumer);
        if (!a || !b)
            continue;
        root.append(svg("path", {
            d: `M${a.x + 174} ${a.y + 25} C${a.x + 195} ${a.y + 25},${b.x - 22} ${b.y + 25},${b.x} ${b.y + 25}`,
            "marker-end": "url(#arrow)",
        }));
    }
    for (const n of nodes) {
        const c = p.get(n.id);
        const g = svg("g", {
            class: n.kind.replace(/[^a-zA-Z0-9_-]/g, ""),
            transform: `translate(${c.x},${c.y})`,
        });
        g.append(svg("rect", { width: 174, height: 52, rx: 7 }));
        const t = svg("text", { x: 10, y: 20 });
        t.textContent = n.name.length > 23 ? n.name.slice(0, 21) + "…" : n.name;
        const sub = svg("text", { x: 10, y: 37, class: "sub" });
        sub.textContent = (n.sub || n.kind).slice(0, 27);
        const title = svg("title", {});
        title.textContent = `${n.name} · ${n.sub || n.kind}`;
        g.append(t, sub, title);
        if (onSelect) {
            g.setAttribute("tabindex", "0");
            g.setAttribute("role", "button");
            g.setAttribute("aria-label", n.name);
            g.style.cursor = "pointer";
            g.addEventListener("click", () => onSelect(n.id));
            g.addEventListener("keydown", (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(n.id);
                }
            });
        }
        root.append(g);
    }
    host.append(root);
}
export function injectorGraph(d) {
    const nodes = d.injectors.map((i) => ({
        id: i.id,
        name: i.name,
        kind: i.kind,
        sub: i.providers ? `${i.providers.length} providers` : i.kind,
    }));
    const edges = d.injectors
        .slice(1)
        .map((i, k) => ({ producer: d.injectors[k].id, consumer: i.id }));
    return { nodes, edges };
}
