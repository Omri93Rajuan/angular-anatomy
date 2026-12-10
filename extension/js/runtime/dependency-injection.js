export function inspectInjection(selected, result, debug) {
    const { ng, fn, attempt, str, name, tokenName, capabilities, privateApi } = debug;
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
    const metadata = privateApi.injectorMetadata;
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
        let path = privateApi.resolutionPath(injector);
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
            const raw = privateApi.providers(inj);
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
            const raw = privateApi.dependencies(injector, inst.constructor);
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
    return injector;
}
