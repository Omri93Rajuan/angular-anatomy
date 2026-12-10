import { inspectInjection } from "./dependency-injection.js";
import { inspectSignals } from "./signals.js";
export function inspectDetail(request, selected, debug) {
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
    const injector = inspectInjection(selected, result, debug);
    inspectSignals(request, selected, injector, result, debug);
    return result;
}
