export function angularDebug() {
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
    const component = (el) => attempt(() => fn("getComponent")
        ? ng.getComponent(el)
        : fn("probe")
            ? ng.probe(el)?.componentInstance
            : null, null);
    const privateApi = {
        standalone: (instance) => {
            const value = own(own(instance?.constructor, "ɵcmp"), "standalone");
            return typeof value === "boolean" ? value : null;
        },
        injectorMetadata: (injector) => fn("ɵgetInjectorMetadata")
            ? attempt(() => ng.ɵgetInjectorMetadata(injector), null)
            : null,
        resolutionPath: (injector) => fn("ɵgetInjectorResolutionPath")
            ? attempt(() => ng.ɵgetInjectorResolutionPath(injector), null)
            : null,
        providers: (injector) => fn("ɵgetInjectorProviders")
            ? attempt(() => ng.ɵgetInjectorProviders(injector), null)
            : null,
        dependencies: (injector, constructor) => fn("ɵgetDependenciesFromInjectable")
            ? attempt(() => ng.ɵgetDependenciesFromInjectable(injector, constructor), null)
            : null,
        signalGraph: (injector) => fn("ɵgetSignalGraph")
            ? attempt(() => ng.ɵgetSignalGraph(injector), null)
            : null,
    };
    return {
        ng,
        fn,
        attempt,
        str,
        own,
        name,
        tokenName,
        capabilities,
        component,
        privateApi,
    };
}
