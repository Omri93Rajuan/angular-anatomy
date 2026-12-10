export function interact(request, records) {
    const own = (o, k) => {
        try {
            return Object.getOwnPropertyDescriptor(o, k)?.value;
        }
        catch {
            return undefined;
        }
    };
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
        return found || state.id
            ? { picking: "selected", id: found?.node.id || state.id }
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
    throw new Error("Unknown interaction request");
}
