/** Serialized as a fixed, bundled function into the inspected page. No closure dependencies. */
export function collect(request) {
    const ng = globalThis.ng;
    const fn = (k) => typeof ng?.[k] === "function";
    const attempt = (f, fallback) => {
        try {
            return f();
        }
        catch {
            return fallback;
        }
    };
    const str = (v) => (typeof v === "string" ? v.slice(0, 240) : "");
    const own = (o, k) => attempt(() => Object.getOwnPropertyDescriptor(o, k)?.value, undefined);
    const name = (v) => attempt(() => typeof v === "string"
        ? str(v)
        : typeof v === "function"
            ? str(v.name) || "(anonymous)"
            : str(v?.constructor?.name) || "Unknown", "Unknown");
    const tokenName = (v) => attempt(() => typeof v === "string" || typeof v === "function"
        ? name(v)
        : str(own(v, "_desc")) || str(own(v, "description")) || name(v), "Unknown");
    // Follow changes is handled before component discovery, so polling its revision never scans the page.
    const watchStore = document.documentElement, watchKey = "__angularAnatomyWatchState__";
    if (request.kind === "watch-stop") {
        const state = own(watchStore, watchKey);
        if (state?.observer)
            state.observer.disconnect();
        delete watchStore[watchKey];
        return { watching: false, revision: 0 };
    }
    if (request.kind === "watch-start") {
        const previous = own(watchStore, watchKey);
        if (previous?.observer)
            return { watching: true, revision: previous.revision || 0 };
        const state = { revision: 0, observer: undefined };
        state.observer = new MutationObserver((changes) => {
            for (const change of changes) {
                if (change.type === "childList" || change.type === "attributes") {
                    state.revision++;
                    break;
                }
            }
        });
        state.observer.observe(document.documentElement, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ["class", "style", "hidden", "open", "aria-expanded"],
        });
        watchStore[watchKey] = state;
        return { watching: true, revision: 0 };
    }
    if (request.kind === "watch-result") {
        const state = own(watchStore, watchKey);
        return {
            watching: !!state?.observer,
            revision: typeof state?.revision === "number" ? state.revision : 0,
        };
    }
    const capabilities = {
        components: fn("getComponent") || fn("probe"),
        legacy: !fn("getComponent") && fn("probe"),
        owner: fn("getOwningComponent"),
        injector: fn("getInjector") || fn("probe"),
        providers: fn("ɵgetInjectorProviders"),
        resolution: fn("ɵgetInjectorResolutionPath"),
        dependencies: fn("ɵgetDependenciesFromInjectable"),
        signalFields: fn("isSignal"),
        signalGraph: fn("ɵgetSignalGraph"),
    };
    const warnings = [];
    const roots = Array.from(document.querySelectorAll("[ng-version]"));
    const versions = [
        ...new Set(roots.map((x) => str(x.getAttribute("ng-version"))).filter(Boolean)),
    ];
    const version = versions.join(", ") || "unknown";
    const component = (el) => attempt(() => fn("getComponent")
        ? ng.getComponent(el)
        : fn("probe")
            ? ng.probe(el)?.componentInstance
            : null, null);
    const domInfo = (el) => {
        const style = getComputedStyle(el);
        const attrs = Array.from(el.attributes)
            .filter((attribute) => attribute.name.toLowerCase() !== "value")
            .slice(0, 80)
            .map((attribute) => ({
            name: attribute.name,
            value: attribute.name.toLowerCase() === "type" &&
                attribute.value.toLowerCase() === "password"
                ? "password"
                : attribute.value.slice(0, 160),
        }));
        const edge = (prefix) => ["top", "right", "bottom", "left"]
            .map((side) => style.getPropertyValue(`${prefix}-${side}-width`).trim())
            .join(" ");
        return {
            id: el.id || null,
            classes: Array.from(el.classList).slice(0, 30),
            attributes: attrs,
            likelyComponent: el.localName.includes("-") &&
                attrs.some((attribute) => attribute.name.startsWith("_nghost-")),
            box: {
                margin: ["margin-top", "margin-right", "margin-bottom", "margin-left"]
                    .map((property) => style.getPropertyValue(property).trim())
                    .join(" "),
                border: edge("border"),
                padding: [
                    "padding-top",
                    "padding-right",
                    "padding-bottom",
                    "padding-left",
                ]
                    .map((property) => style.getPropertyValue(property).trim())
                    .join(" "),
                content: `${Math.max(0, el.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) || 0}px × ${Math.max(0, el.getBoundingClientRect().height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) || 0}px`,
            },
        };
    };
    const instances = new Map();
    const records = [];
    // Optimized Angular builds commonly omit the public debug helpers altogether.
    // In that case we offer a bounded DOM-only view of each Angular root. It is
    // deliberately separate from component discovery: a DOM node is never
    // presented as a guessed Angular component.
    let domFallback = !capabilities.components && roots.length > 0;
    const maxElements = 20000, maxNodes = domFallback ? 700 : 1800, maxMs = 450;
    const start = performance.now();
    let scanned = 0, truncated = false;
    // Explicit iterative traversal covers open shadow roots, never closed roots or cross-frame DOM.
    const stack = [];
    if (domFallback) {
        for (let i = roots.length - 1; i >= 0; i--)
            stack.push({
                el: roots[i],
                id: `dom:${i}`,
                parent: null,
                version: str(roots[i].getAttribute("ng-version")) || "unknown",
            });
    }
    else if (document.documentElement)
        stack.push({
            el: document.documentElement,
            id: "0",
            parent: null,
            version: "unknown",
        });
    while (stack.length) {
        if (scanned >= maxElements ||
            records.length >= maxNodes ||
            performance.now() - start > maxMs) {
            truncated = true;
            break;
        }
        const item = stack.pop();
        const { el, id } = item;
        scanned++;
        const v = str(el.getAttribute("ng-version")) || item.version;
        let parent = item.parent;
        const inst = capabilities.components ? component(el) : null;
        if (domFallback) {
            const r = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            const visible = r.width > 1 &&
                r.height > 1 &&
                style.display !== "none" &&
                style.visibility !== "hidden";
            if (visible) {
                const node = {
                    id,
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
                    dom: domInfo(el),
                };
                records.push({ el, instance: null, node });
                parent = id;
            }
        }
        else if (inst && !instances.has(inst)) {
            const r = el.getBoundingClientRect();
            const md = fn("getDirectiveMetadata")
                ? attempt(() => ng.getDirectiveMetadata(inst), null)
                : null;
            const node = {
                id,
                kind: "component",
                name: name(inst),
                tag: el.localName,
                version: v,
                parent,
                visualParent: parent,
                depth: 0,
                rect: { x: r.x, y: r.y, w: r.width, h: r.height },
                directives: [],
                strategy: md?.changeDetection === 0
                    ? "OnPush"
                    : md?.changeDetection === 1
                        ? Number(v.split(".")[0]) >= 22
                            ? "Eager"
                            : "Default"
                        : "Unknown",
                standalone: typeof md?.standalone === "boolean"
                    ? md.standalone
                    : typeof own(own(inst.constructor, "ɵcmp"), "standalone") ===
                        "boolean"
                        ? own(own(inst.constructor, "ɵcmp"), "standalone")
                        : null,
                dom: domInfo(el),
            };
            if (fn("getDirectives"))
                node.directives = attempt(() => {
                    const d = ng.getDirectives(el);
                    return Array.isArray(d)
                        ? d
                            .slice(0, 50)
                            .filter((x) => x !== inst)
                            .map(name)
                        : [];
                }, []);
            records.push({ el, instance: inst, node });
            instances.set(inst, id);
            parent = id;
        }
        const children = el.children;
        for (let i = children.length - 1; i >= 0; i--)
            stack.push({ el: children[i], id: `${id}.${i}`, parent, version: v });
        const shadow = el.shadowRoot?.children;
        if (shadow)
            for (let i = shadow.length - 1; i >= 0; i--)
                stack.push({ el: shadow[i], id: `${id}.s${i}`, parent, version: v });
    }
    // Angular 12 production builds may still expose the legacy `ng.probe`
    // function even though it cannot inspect any host. Retry as a DOM fallback
    // when that apparent capability produced no actual component records.
    if (!records.length && roots.length && !domFallback) {
        domFallback = true;
        const deadline = performance.now() + 250;
        const fallbackStack = [];
        for (let i = roots.length - 1; i >= 0; i--)
            fallbackStack.push({
                el: roots[i],
                id: `dom:${i}`,
                parent: null,
                version: str(roots[i].getAttribute("ng-version")) || "unknown",
            });
        while (fallbackStack.length) {
            if (records.length >= 700 || performance.now() > deadline) {
                truncated = true;
                break;
            }
            const item = fallbackStack.pop();
            const { el, id } = item;
            scanned++;
            const v = str(el.getAttribute("ng-version")) || item.version;
            let parent = item.parent;
            const r = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            const visible = r.width > 1 &&
                r.height > 1 &&
                style.display !== "none" &&
                style.visibility !== "hidden";
            if (visible) {
                const node = {
                    id,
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
                    dom: domInfo(el),
                };
                records.push({ el, instance: null, node });
                parent = id;
            }
            for (let i = el.children.length - 1; i >= 0; i--)
                fallbackStack.push({
                    el: el.children[i],
                    id: `${id}.${i}`,
                    parent,
                    version: v,
                });
            const shadow = el.shadowRoot?.children;
            if (shadow)
                for (let i = shadow.length - 1; i >= 0; i--)
                    fallbackStack.push({
                        el: shadow[i],
                        id: `${id}.s${i}`,
                        parent,
                        version: v,
                    });
        }
    }
    const map = new Map(records.map((r) => [r.node.id, r.node]));
    if (capabilities.owner)
        for (const r of records) {
            const owner = attempt(() => ng.getOwningComponent(r.el), null);
            const id = instances.get(owner);
            if (id && id !== r.node.id)
                r.node.parent = id;
        }
    for (const { node } of records) {
        let p = node.parent, d = 0;
        const seen = new Set([node.id]);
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
    if (truncated)
        warnings.push("Scan budget reached; results are partial.");
    if (domFallback)
        warnings.push("Angular debug APIs are unavailable. Showing a bounded DOM fallback, not verified Angular components.");
    else if (!capabilities.owner)
        warnings.push("Component relationships use DOM ancestry; projected views may differ.");
    if (request.kind === "snapshot") {
        const status = records.length && !domFallback
            ? "ok"
            : roots.length || capabilities.components
                ? "limited"
                : "not-angular";
        if (status === "limited" && !domFallback)
            warnings.push("No inspectable components. Use a development build with debug APIs enabled.");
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
            warnings: [...new Set(warnings)],
        };
        if (request.visual !== false && records.length)
            reply.visual = captureVisual();
        return reply;
    }
    // A bounded, inert paint list. No HTML, application scripts, event handlers or remote URLs cross the bridge.
    function captureVisual() {
        const items = [], notes = [];
        let omitted = 0, truncated = false, bytes = 0, visits = 0;
        // The expanded tier is always explicit: it trades more inspected-page work for fidelity.
        const budget = request.kind === "snapshot" && request.visualBudget === "expanded"
            ? "expanded"
            : "standard";
        const multiplier = budget === "expanded" ? 2 : 1;
        const deadline = performance.now() + 650 * multiplier, maxItems = 4500 * multiplier, maxBytes = 1_700_000 * multiplier;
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
        const safe = (v) => v.length <= 600 &&
            !/url\s*\(|image-set\s*\(|@import|var\s*\(|[<>]/i.test(v)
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
            if (++visits > 18000 * multiplier ||
                performance.now() > deadline ||
                truncated) {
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
            const assigned = el instanceof HTMLSlotElement
                ? el.assignedNodes({ flatten: true })
                : [];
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
    // Explicit page interaction commands use an inert, pointer-transparent overlay. The picker
    // intercepts only its single confirming click, then removes every listener and overlay.
    const interactionStore = document.documentElement;
    const pickerKey = "__angularAnatomyPickerState__";
    const clamp = (value, fallback, min, max) => typeof value === "number" && Number.isFinite(value)
        ? Math.max(min, Math.min(max, Math.round(value)))
        : fallback;
    const overlay = (rect) => {
        const node = document.createElement("div"), size = rect;
        const width = size.width ?? size.w ?? 0, height = size.height ?? size.h ?? 0;
        node.setAttribute("aria-hidden", "true");
        node.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;left:${Math.round(rect.x)}px;top:${Math.round(rect.y)}px;width:${Math.max(0, Math.round(width))}px;height:${Math.max(0, Math.round(height))}px;border:2px solid #8ab4f8;background:rgba(138,180,248,.12);box-shadow:0 0 0 1px rgba(0,0,0,.55);`;
        document.documentElement.append(node);
        return node;
    };
    const componentAt = (target) => {
        if (!(target instanceof Element))
            return undefined;
        let match;
        for (const record of records)
            if (record.el === target || record.el.contains(target))
                if (!match || record.node.depth >= match.node.depth)
                    match = record;
        return match;
    };
    if (request.kind === "highlight") {
        const target = records.find((record) => record.node.id === request.id);
        if (!target)
            return { highlighted: false };
        const marker = overlay(target.el.getBoundingClientRect()), duration = clamp(request.durationMs, 1200, 250, 5000);
        setTimeout(() => marker.remove(), duration);
        return { highlighted: true };
    }
    if (request.kind === "pick-cancel") {
        const state = own(interactionStore, pickerKey);
        if (state?.finish)
            state.finish("cancelled");
        return { picking: "cancelled" };
    }
    if (request.kind === "pick-result") {
        const state = own(interactionStore, pickerKey);
        if (!state)
            return { picking: "cancelled" };
        if (state.status === "active")
            return { picking: "active" };
        const target = state.target;
        const found = target
            ? records.find((record) => record.el === target)
            : undefined;
        delete interactionStore[pickerKey];
        return found
            ? { picking: "selected", id: found.node.id }
            : { picking: "cancelled" };
    }
    if (request.kind === "pick-start") {
        const previous = own(interactionStore, pickerKey);
        if (previous?.finish)
            previous.finish("cancelled");
        const marker = overlay({ x: 0, y: 0, w: 0, h: 0 }), state = {
            status: "active",
            target: null,
            marker,
            finish: undefined,
            timer: 0,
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
            if (!match)
                return;
            event.preventDefault();
            event.stopImmediatePropagation();
            state.target = match.el;
            state.finish("selected");
        };
        const escape = (event) => {
            if (event.key === "Escape") {
                event.preventDefault();
                state.finish("cancelled");
            }
        };
        state.finish = (status) => {
            if (state.status !== "active")
                return;
            state.status = status;
            clearTimeout(state.timer);
            document.removeEventListener("pointermove", update, true);
            document.removeEventListener("click", complete, true);
            document.removeEventListener("keydown", escape, true);
            marker.remove();
            if (status === "cancelled")
                delete interactionStore[pickerKey];
        };
        state.timer = setTimeout(() => state.finish("cancelled"), clamp(request.timeoutMs, 15000, 1000, 30000));
        interactionStore[pickerKey] = state;
        document.addEventListener("pointermove", update, true);
        document.addEventListener("click", complete, true);
        document.addEventListener("keydown", escape, true);
        return { picking: "active" };
    }
    const selected = records.find((r) => r.node.id === request.id);
    if (request.kind === "reveal") {
        // Chrome command-line inspect is passed through by the bridge separately; scroll only on explicit request.
        if (selected)
            selected.el.scrollIntoView({
                block: "center",
                inline: "nearest",
                behavior: "instant",
            });
        return { revealed: !!selected };
    }
    const result = {
        id: request.id,
        name: selected?.node.name || "Component no longer available",
        injectors: [],
        dependencies: null,
        signals: {
            mode: "unavailable",
            nodes: [],
            edges: [],
            note: "Signal inspection unavailable.",
        },
        warnings: [],
    };
    if (!selected) {
        result.warnings.push("Refresh the component tree; the selected DOM path changed.");
        return result;
    }
    if (selected.node.kind === "dom") {
        result.warnings.push("This is a DOM fallback node. Angular component, injector and signal metadata are unavailable in this production build.");
        return result;
    }
    const inst = selected.instance, el = selected.el;
    const injector = attempt(() => fn("getInjector")
        ? ng.getInjector(el)
        : fn("probe")
            ? ng.probe(el)?.injector
            : null, null);
    const injectors = new Map();
    const sources = new Map();
    const identities = new WeakMap();
    let identitiesCounter = 0;
    const metadata = (inj) => fn("ɵgetInjectorMetadata")
        ? attempt(() => ng.ɵgetInjectorMetadata(inj), null)
        : null;
    const findInjector = (inj) => {
        if (!inj)
            return null;
        const md = metadata(inj);
        return (injectors.get(inj) ||
            (md?.type === "element" && md.source
                ? sources.get(md.source)
                : undefined) ||
            null);
    };
    if (injector) {
        let path = fn("ɵgetInjectorResolutionPath")
            ? attempt(() => ng.ɵgetInjectorResolutionPath(injector), null)
            : null;
        if (!Array.isArray(path) || !path.length) {
            path = [injector];
            if (capabilities.resolution)
                result.warnings.push("Injector resolution path unavailable for this component.");
        }
        for (const inj of path.slice(0, 100)) {
            if (!inj || findInjector(inj))
                continue;
            const md = metadata(inj);
            const id = `i${result.injectors.length}`;
            injectors.set(inj, id);
            if (md?.type === "element" && md.source)
                sources.set(md.source, id);
            const raw = capabilities.providers
                ? attempt(() => ng.ɵgetInjectorProviders(inj), null)
                : null;
            const entry = {
                id,
                kind: str(md?.type) || "unknown",
                name: typeof md?.source === "string"
                    ? str(md.source)
                    : md?.source instanceof Element
                        ? md.source.localName
                        : name(inj),
                providers: Array.isArray(raw)
                    ? raw.slice(0, 200).map((p) => ({
                        name: tokenName(p?.token ?? p),
                        kind: p?.isViewProvider
                            ? "view provider"
                            : p?.provider?.useFactory
                                ? "factory"
                                : p?.provider?.useValue !== undefined
                                    ? "value"
                                    : p?.provider?.useExisting
                                        ? "alias"
                                        : "provider",
                        multi: typeof p?.provider?.multi === "boolean"
                            ? p.provider.multi
                            : null,
                    }))
                    : null,
            };
            result.injectors.push(entry);
        }
        if (capabilities.dependencies) {
            const raw = attempt(() => ng.ɵgetDependenciesFromInjectable(injector, inst.constructor), null);
            if (Array.isArray(raw?.dependencies))
                result.dependencies = raw.dependencies
                    .slice(0, 300)
                    .map((d) => {
                    const flags = d?.flags;
                    const flagNames = typeof flags === "number"
                        ? [
                            [1, "Host"],
                            [2, "Self"],
                            [4, "SkipSelf"],
                            [8, "Optional"],
                        ]
                            .filter(([bit]) => !!(flags & Number(bit)))
                            .map(([, label]) => String(label))
                        : flags && typeof flags === "object"
                            ? Object.keys(flags).filter((k) => flags[k] === true)
                            : [];
                    const val = d?.value;
                    let instanceId = null;
                    if (val !== null &&
                        (typeof val === "object" || typeof val === "function")) {
                        instanceId = identities.get(val) || `v${identitiesCounter++}`;
                        identities.set(val, instanceId);
                    }
                    return {
                        name: tokenName(d?.token),
                        flags: flagNames,
                        injectorId: findInjector(d?.providedIn ?? d?.injector),
                        instanceId,
                    };
                });
        }
    }
    function primitive(v) {
        if (!request || request.kind !== "detail" || !request.values)
            return undefined;
        if (v === null)
            return "null";
        if (v === undefined)
            return "undefined";
        if (typeof v === "string")
            return v.slice(0, 120);
        if (["number", "boolean", "bigint"].includes(typeof v))
            return String(v);
        return undefined;
    }
    if (injector && capabilities.signalGraph) {
        const raw = attempt(() => ng.ɵgetSignalGraph(injector), null);
        if (Array.isArray(raw?.nodes) && Array.isArray(raw?.edges)) {
            const nodes = raw.nodes
                .slice(0, 400)
                .map((n, i) => ({
                id: `s${i}`,
                name: str(n?.debugName) ||
                    str(n?.label) ||
                    str(n?.name) ||
                    `${str(n?.kind) || "reactive"} ${i + 1}`,
                kind: str(n?.kind) || "unknown",
                ...(request.values && primitive(n?.value) !== undefined
                    ? { value: primitive(n?.value) }
                    : {}),
            }));
            const edges = raw.edges
                .slice(0, 1600)
                .filter((e) => Number.isInteger(e?.producer) &&
                Number.isInteger(e?.consumer) &&
                e.producer >= 0 &&
                e.consumer >= 0 &&
                e.producer < nodes.length &&
                e.consumer < nodes.length)
                .map((e) => ({
                producer: `s${e.producer}`,
                consumer: `s${e.consumer}`,
            }));
            result.signals = {
                mode: "graph",
                nodes,
                edges,
                note: raw.nodes.length > 400 || raw.edges.length > 1600
                    ? "Angular debug graph; truncated to safety budget."
                    : "Angular runtime debug graph. Edges point from producer to consumer.",
            };
            return result;
        }
        result.warnings.push("Signal graph API returned no compatible graph; trying field discovery.");
    }
    const major = Number(selected.node.version.split(".")[0]);
    if (capabilities.signalFields || major >= 16) {
        const nodes = [];
        for (const key of attempt(() => Object.getOwnPropertyNames(inst).slice(0, 500), [])) {
            const v = own(inst, key);
            if (typeof v !== "function")
                continue;
            const symbol = attempt(() => Object.getOwnPropertySymbols(v).find((s) => s.description === "SIGNAL"), undefined);
            if (!(capabilities.signalFields
                ? attempt(() => ng.isSignal(v), false)
                : !!symbol))
                continue;
            const internal = symbol ? own(v, symbol) : undefined;
            nodes.push({
                id: `s${nodes.length}`,
                name: str(key),
                kind: str(own(internal, "kind")) ||
                    (typeof own(v, "set") === "function"
                        ? "signal"
                        : "signal (read-only)"),
                ...(request.values &&
                    internal &&
                    primitive(own(internal, "value")) !== undefined
                    ? { value: primitive(own(internal, "value")) }
                    : {}),
            });
            if (nodes.length >= 400)
                break;
        }
        result.signals = {
            mode: "fields",
            nodes,
            edges: [],
            note: "Own signal fields only. No inferred dependency edges, effects or getter execution.",
        };
    }
    return result;
}
