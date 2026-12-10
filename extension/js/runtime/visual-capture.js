import { visualBudget as limitsForVisual } from "./budgets.js";
const attempt = (run, fallback) => {
    try {
        return run();
    }
    catch {
        return fallback;
    }
};
export function captureVisual(records, visualBudget = "standard") {
    const items = [], notes = [];
    let omitted = 0, truncated = false, bytes = 0, visits = 0;
    // The expanded tier is always explicit: it trades more inspected-page work for fidelity.
    const budget = visualBudget === "expanded" ? "expanded" : "standard";
    const limits = limitsForVisual(budget === "expanded");
    const deadline = performance.now() + limits.milliseconds, maxItems = limits.items, maxBytes = limits.characters;
    const viewport = { x: 0, y: 0, w: innerWidth, h: innerHeight };
    const hosts = new Map(records.map((r) => [r.el, r.node.id]));
    const rect = (r) => ({
        x: r.x,
        y: r.y,
        w: r.width,
        h: r.height,
    });
    const intersection = (a, b) => {
        const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
        return {
            x,
            y,
            w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x),
            h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y),
        };
    };
    const visible = (r, c) => {
        const i = intersection(r, c);
        return i.w > 0 && i.h > 0;
    };
    const safe = (v) => v.length <= 600 && !/url\s*\(|image-set\s*\(|@import|var\s*\(|[<>]/i.test(v)
        ? v
        : "";
    const style = (cs, keys) => {
        const out = {};
        for (const k of keys) {
            const v = safe(cs.getPropertyValue(k));
            if (v)
                out[k] = v;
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
        "box-shadow",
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
        "text-transform",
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
    const svgTags = new Set([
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
    const svgAttrs = new Set([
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
    ]);
    let shapes = 0;
    function shape(e, depth = 0) {
        if (depth > 16 || ++shapes > 2000 || !svgTags.has(e.localName))
            return undefined;
        const attrs = {};
        for (const a of Array.from(e.attributes))
            if (svgAttrs.has(a.name) &&
                a.value.length <= 12000 &&
                !/url\s*\(|[<>]/i.test(a.value))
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
            "font-weight",
        ]) {
            const v = safe(cs.getPropertyValue(k));
            if (v)
                attrs[k] = v;
        }
        const children = Array.from(e.children)
            .slice(0, 200)
            .map((c) => shape(c, depth + 1))
            .filter((c) => !!c);
        return {
            tag: e.localName,
            attrs,
            children,
            ...(["text", "tspan"].includes(e.localName)
                ? {
                    text: Array.from(e.childNodes)
                        .filter((n) => n.nodeType === 3)
                        .map((n) => n.textContent || "")
                        .join("")
                        .slice(0, 300),
                }
                : {}),
        };
    }
    const image = (e) => attempt(() => {
        const w = e instanceof HTMLImageElement ? e.naturalWidth : e.width, h = e instanceof HTMLImageElement ? e.naturalHeight : e.height;
        if (!w || !h)
            return undefined;
        const scale = Math.min(1, 900 / w, 900 / h);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx)
            return undefined;
        ctx.drawImage(e, 0, 0, canvas.width, canvas.height);
        const data = canvas.toDataURL("image/png");
        return data.length <= 350000 ? data : undefined;
    }, undefined);
    const range = document.createRange();
    function paintText(node, owner, clip, cs, opacity) {
        const value = node.data;
        if (!value.trim() || value.length > 12000) {
            if (value.length > 12000)
                omitted++;
            return;
        }
        const st = style(cs, textKeys);
        st.opacity = String(opacity);
        // Use the real browser's line boxes, not a guessed width or a clone's text wrapping.
        const tokens = Array.from(value.matchAll(/\S+|\s+/gu));
        let group;
        const flush = () => {
            if (!group)
                return;
            const text = value.slice(group.start, group.end).replace(/\s+/g, " ");
            if (text.trim() && visible(group.r, clip))
                add({
                    owner,
                    kind: "text",
                    rect: group.r,
                    clip,
                    style: st,
                    text: text.slice(0, 1500),
                });
            group = undefined;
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
                        const r = rect(range.getBoundingClientRect());
                        if (r.w && r.h && visible(r, clip))
                            add({
                                owner,
                                kind: "text",
                                rect: r,
                                clip,
                                style: st,
                                text: value[i],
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
            if (!r.w || !r.h)
                continue;
            if (group &&
                Math.abs(group.r.y - r.y) < 1 &&
                Math.abs(group.r.h - r.h) < 2 &&
                Math.abs(group.r.x + group.r.w - r.x) < 4) {
                group.end = end;
                group.r.w = r.x + r.w - group.r.x;
            }
            else {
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
            depth: 0,
        },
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
        if (!(node instanceof Element))
            continue;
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
            "select",
        ].includes(el.localName) ||
            el.hasAttribute("data-anatomy-private") ||
            (el.hasAttribute("contenteditable") &&
                el.getAttribute("contenteditable") !== "false")) {
            if (owner)
                omitted++;
            continue;
        }
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.contentVisibility === "hidden")
            continue;
        opacity *= Number(cs.opacity) || 0;
        if (opacity <= 0)
            continue;
        const r = rect(el.getBoundingClientRect()), shown = cs.visibility === "visible";
        let childClip = clip;
        if (/hidden|clip|scroll|auto/.test(cs.overflowX + " " + cs.overflowY) &&
            r.w &&
            r.h) {
            const client = {
                x: r.x + el.clientLeft,
                y: r.y + el.clientTop,
                w: el.clientWidth,
                h: el.clientHeight,
            };
            childClip = intersection(clip, {
                x: /hidden|clip|scroll|auto/.test(cs.overflowX) ? client.x : clip.x,
                y: /hidden|clip|scroll|auto/.test(cs.overflowY) ? client.y : clip.y,
                w: /hidden|clip|scroll|auto/.test(cs.overflowX) ? client.w : clip.w,
                h: /hidden|clip|scroll|auto/.test(cs.overflowY) ? client.h : clip.h,
            });
        }
        if (owner && shown && visible(r, clip)) {
            // Transparent DOM wrappers are recorded separately, then shown only on explicit request.
            // They carry geometry only: no application HTML, attributes or text cross the bridge.
            if (el !== document.body &&
                el !== document.documentElement &&
                r.w >= 2 &&
                r.h >= 2)
                add({
                    owner,
                    kind: "frame",
                    rect: r,
                    clip,
                    style: {},
                    depth: entry.depth,
                });
            const st = style(cs, boxKeys);
            st.opacity = String(opacity);
            if (cs.backgroundColor !== "rgba(0, 0, 0, 0)" ||
                cs.backgroundImage !== "none" ||
                cs.boxShadow !== "none" ||
                [
                    cs.borderTopWidth,
                    cs.borderRightWidth,
                    cs.borderBottomWidth,
                    cs.borderLeftWidth,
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
                        svg: tree,
                    });
                else
                    omitted++;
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
                            "border-radius": safe(cs.borderRadius),
                        },
                        image: data,
                    });
                else
                    omitted++;
                continue;
            }
            if (cs.backgroundImage !== "none" && !st["background-image"])
                omitted++;
            for (const pseudo of ["::before", "::after"]) {
                const pc = getComputedStyle(el, pseudo);
                if (pc.content !== "none" && pc.content !== "normal")
                    omitted++;
            }
        }
        if (childClip.w <= 0 || childClip.h <= 0)
            continue;
        const assigned = el instanceof HTMLSlotElement ? el.assignedNodes({ flatten: true }) : [];
        const children = el.shadowRoot
            ? Array.from(el.shadowRoot.childNodes)
            : assigned.length
                ? assigned
                : Array.from(el.childNodes);
        for (let i = children.length - 1; i >= 0; i--) {
            const child = children[i];
            todo.push({
                node: child,
                owner,
                clip: childClip,
                opacity,
                depth: entry.depth + 1,
                cs: shown ? cs : undefined,
            });
        }
    }
    if (truncated)
        notes.push(`Visual capture ${budget} budget reached; some content is missing.`);
    if (omitted)
        notes.push(`${omitted} unsupported or private visual elements omitted.`);
    const bg = getComputedStyle(document.body || document.documentElement).backgroundColor;
    const html = getComputedStyle(document.documentElement).backgroundColor;
    return {
        items,
        background: bg === "rgba(0, 0, 0, 0)"
            ? html === "rgba(0, 0, 0, 0)"
                ? "rgb(255, 255, 255)"
                : html
            : bg,
        truncated,
        omitted,
        notes,
        budget,
    };
}
