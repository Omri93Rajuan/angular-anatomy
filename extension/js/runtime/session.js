export function sessionIdentity() {
    const attempt = (f, fallback) => {
        try {
            return f();
        }
        catch {
            return fallback;
        }
    };
    const own = (o, k) => attempt(() => Object.getOwnPropertyDescriptor(o, k)?.value, undefined);
    const identityKey = Symbol.for("angular-anatomy.identities.v1");
    let identityState = own(document, identityKey);
    if (!identityState?.components || !identityState?.elements) {
        identityState = {
            components: new WeakMap(),
            elements: new WeakMap(),
            next: 1,
        };
        attempt(() => Object.defineProperty(document, identityKey, { value: identityState }), undefined);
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
