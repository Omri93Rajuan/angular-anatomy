export function inspectSignals(request, selected, injector, result, debug) {
    const { ng, attempt, str, own, capabilities, privateApi } = debug;
    const inst = selected.instance;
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
        const raw = privateApi.signalGraph(injector);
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
            return;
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
}
