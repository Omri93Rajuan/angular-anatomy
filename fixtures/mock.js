const params = new URLSearchParams(location.search),
  mode = params.get("mode") || "modern";
const root = document.querySelector("app-root");
root.setAttribute(
  "ng-version",
  mode === "legacy"
    ? "7.2.0"
    : mode === "old"
      ? "14.2.0"
      : mode === "fields"
        ? "16.2.0"
        : "22.2.0",
);
class AuthService {}
class OrdersService {}
const auth = new AuthService(),
  orders = new OrdersService();
const map = new Map(),
  inj = new Map(),
  sym = Symbol("SIGNAL");
const signal = (value, kind = "signal") => {
  const f = () => {
    throw Error("The collector must not invoke signal functions");
  };
  f[sym] = { value, kind };
  if (kind === "signal") f.set = () => {};
  return f;
};
for (const el of document.querySelectorAll(
  "app-root,app-shell,app-toolbar,app-dashboard,app-sidebar,app-card,app-hidden",
)) {
  const label =
    el.localName
      .split("-")
      .map((s) => s[0].toUpperCase() + s.slice(1))
      .join("") + "Component";
  const c = new { [label]: class {} }[label]();
  if (el.localName === "app-card") {
    c.total = signal(42);
    c.double = signal(84, "computed");
    c.secret = signal("<img src=x onerror=alert(1)>");
    Object.defineProperty(c, "danger", {
      get() {
        throw Error("getter executed");
      },
    });
  }
  map.set(el, c);
  inj.set(el, { el });
}
const environment = { type: "environment" },
  nil = { type: "null" };
const component = (el) => map.get(el) || null;
const owner = (el) => {
  let p = el.parentElement;
  while (p && !map.has(p)) p = p.parentElement;
  return map.get(p) || null;
};
const modern = {
  getComponent: component,
  getOwningComponent: owner,
  getInjector: (el) => inj.get(el),
  getDirectiveMetadata: () => ({ changeDetection: 0, standalone: true }),
  getDirectives: () => [],
  isSignal: (v) => !!v?.[sym],
  ɵgetInjectorMetadata: (i) =>
    i.el
      ? { type: "element", source: i.el }
      : {
          type: i.type,
          source: i.type === "environment" ? "RootEnvironment" : null,
        },
  ɵgetInjectorProviders: (i) =>
    i === environment
      ? [{ token: AuthService, provider: AuthService }]
      : i.el?.localName === "app-card"
        ? [{ token: OrdersService, provider: OrdersService }]
        : [],
  ɵgetInjectorResolutionPath: (i) => {
    let el = i.el;
    const p = [i];
    while (el?.parentElement) {
      el = el.parentElement;
      if (inj.has(el)) p.push(inj.get(el));
    }
    return [...p, environment, nil];
  },
  ɵgetDependenciesFromInjectable: (i) => ({
    instance: map.get(i.el),
    dependencies:
      i.el?.localName === "app-card"
        ? [
            {
              token: AuthService,
              providedIn: environment,
              value: auth,
              flags: { optional: true },
            },
            { token: OrdersService, providedIn: i, value: orders, flags: 0 },
          ]
        : [],
  }),
  ɵgetSignalGraph: (i) => ({
    nodes:
      i.el?.localName === "app-card"
        ? [
            { id: "a", kind: "signal", label: "total", value: 42 },
            { id: "b", kind: "computed", label: "double", value: 84 },
            { id: "c", kind: "effect", label: "render" },
            {
              id: "d",
              kind: "signal",
              label: "secret",
              value: "<img src=x onerror=alert(1)>",
            },
          ]
        : [],
    edges:
      i.el?.localName === "app-card"
        ? [
            { producer: 0, consumer: 1 },
            { producer: 1, consumer: 2 },
            { producer: 99, consumer: 0 },
          ]
        : [],
  }),
};
if (mode === "legacy")
  window.ng = {
    probe: (el) => ({
      componentInstance: component(el) || owner(el),
      injector: inj.get(el),
    }),
  };
else if (mode === "old")
  window.ng = {
    getComponent: component,
    getOwningComponent: owner,
    getInjector: (el) => inj.get(el),
  };
else if (mode === "fields")
  window.ng = {
    ...modern,
    ɵgetSignalGraph: undefined,
    ɵgetInjectorProviders: undefined,
    isSignal: undefined,
  };
else if (mode === "broken")
  window.ng = {
    ...modern,
    ɵgetSignalGraph: () => {
      throw Error("unsupported");
    },
    ɵgetInjectorProviders: () => {
      throw Error("unsupported");
    },
  };
else if (mode !== "prod" && mode !== "none") window.ng = modern;
else if (mode === "none") root.removeAttribute("ng-version");
window.mockReady = true;
