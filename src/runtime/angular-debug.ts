import type { Capabilities } from "../model.js";
export function angularDebug() {
  // Angular's runtime APIs deliberately cross an untyped, version-dependent boundary.
  type Any = any;
  const ng: Any = (globalThis as Any).ng;
  const fn = (k: string) => typeof ng?.[k] === "function";
  const attempt = <T>(f: () => T, fallback: T): T => {
    try {
      return f();
    } catch {
      return fallback;
    }
  };
  const str = (v: Any) => (typeof v === "string" ? v.slice(0, 240) : "");
  const own = (o: Any, k: PropertyKey): Any =>
    attempt(() => Object.getOwnPropertyDescriptor(o, k)?.value, undefined);
  const name = (v: Any): string =>
    attempt(
      () =>
        typeof v === "string"
          ? str(v)
          : typeof v === "function"
            ? str(v.name) || "(anonymous)"
            : str(v?.constructor?.name) || "Unknown",
      "Unknown",
    );
  const tokenName = (v: Any): string =>
    attempt(
      () =>
        typeof v === "string" || typeof v === "function"
          ? name(v)
          : str(own(v, "_desc")) || str(own(v, "description")) || name(v),
      "Unknown",
    );
  const capabilities: Capabilities = {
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
  const component = (el: Element): Any =>
    attempt(
      () =>
        fn("getComponent")
          ? ng.getComponent(el)
          : fn("probe")
            ? ng.probe(el)?.componentInstance
            : null,
      null,
    );
  const privateApi = {
    standalone: (instance: Any): boolean | null => {
      const value = own(own(instance?.constructor, "ɵcmp"), "standalone");
      return typeof value === "boolean" ? value : null;
    },
    injectorMetadata: (injector: Any) =>
      fn("ɵgetInjectorMetadata")
        ? attempt(() => ng.ɵgetInjectorMetadata(injector), null)
        : null,
    resolutionPath: (injector: Any) =>
      fn("ɵgetInjectorResolutionPath")
        ? attempt(() => ng.ɵgetInjectorResolutionPath(injector), null)
        : null,
    providers: (injector: Any) =>
      fn("ɵgetInjectorProviders")
        ? attempt(() => ng.ɵgetInjectorProviders(injector), null)
        : null,
    dependencies: (injector: Any, constructor: Any) =>
      fn("ɵgetDependenciesFromInjectable")
        ? attempt(
            () => ng.ɵgetDependenciesFromInjectable(injector, constructor),
            null,
          )
        : null,
    signalGraph: (injector: Any) =>
      fn("ɵgetSignalGraph")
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
export type AngularDebug = ReturnType<typeof angularDebug>;
