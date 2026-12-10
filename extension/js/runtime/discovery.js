import { sessionIdentity } from "./session.js";
import { isPrivate } from "./privacy.js";
import { domInfo } from "./dom-metadata.js";
import { pushDescendants } from "./dom-traversal.js";
import { discoveryBudget } from "./budgets.js";
export function discover(debug) {
    const { ng, fn, attempt, str, name, capabilities, component, privateApi } = debug;
    const warnings = [];
    const roots = Array.from(document.querySelectorAll("[ng-version]"));
    const versions = [
        ...new Set(roots.map((x) => str(x.getAttribute("ng-version"))).filter(Boolean)),
    ];
    const version = versions.join(", ") || "unknown";
    // IDs are document-session scoped, not DOM paths. WeakMaps preserve identity
    // through list reorders and do not retain destroyed component/element objects.
    const stableId = sessionIdentity();
    const instances = new Map();
    const records = [];
    // Optimized Angular builds commonly omit the public debug helpers altogether.
    // In that case we offer a bounded DOM-only view of each Angular root. It is
    // deliberately separate from component discovery: a DOM node is never
    // presented as a guessed Angular component.
    let domFallback = !capabilities.components && roots.length > 0;
    const maxElements = discoveryBudget.elements, maxNodes = domFallback
        ? discoveryBudget.fallbackNodes
        : discoveryBudget.components, maxMs = discoveryBudget.milliseconds;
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
        const { el, id: pathId } = item;
        scanned++;
        const v = str(el.getAttribute("ng-version")) || item.version;
        let parent = item.parent;
        const privateSubtree = isPrivate(el);
        if (privateSubtree)
            continue;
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
                    dom: domInfo(el),
                };
                records.push({ el, instance: null, node });
                parent = node.id;
            }
        }
        else if (inst && !instances.has(inst)) {
            const r = el.getBoundingClientRect();
            const md = fn("getDirectiveMetadata")
                ? attempt(() => ng.getDirectiveMetadata(inst), null)
                : null;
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
                strategy: md?.changeDetection === 0
                    ? "OnPush"
                    : md?.changeDetection === 1
                        ? Number(v.split(".")[0]) >= 22
                            ? "Eager"
                            : "Default"
                        : "Unknown",
                standalone: typeof md?.standalone === "boolean"
                    ? md.standalone
                    : privateApi.standalone(inst),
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
            instances.set(inst, nodeId);
            parent = nodeId;
        }
        pushDescendants(stack, el, pathId, parent, v);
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
            if (isPrivate(el))
                continue;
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
                    dom: domInfo(el),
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
    return {
        records,
        roots,
        versions,
        version,
        capabilities,
        warnings,
        domFallback,
        scanned,
        truncated,
    };
}
