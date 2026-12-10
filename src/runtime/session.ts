type Any = any;
export function sessionIdentity() {
  const attempt = <T>(f: () => T, fallback: T): T => {
    try {
      return f();
    } catch {
      return fallback;
    }
  };
  const own = (o: Any, k: PropertyKey): Any =>
    attempt(() => Object.getOwnPropertyDescriptor(o, k)?.value, undefined);
  const identityKey = Symbol.for("angular-anatomy.identities.v1");
  let identityState = own(document, identityKey) as Any;
  if (!identityState?.components || !identityState?.elements) {
    identityState = {
      components: new WeakMap(),
      elements: new WeakMap(),
      next: 1,
    };
    attempt(
      () =>
        Object.defineProperty(document, identityKey, { value: identityState }),
      undefined,
    );
  }
  const stableId = (value: object, prefix: string) => {
    const map =
      prefix === "cmp" ? identityState?.components : identityState?.elements;
    let valueId = map?.get(value);
    if (!valueId) {
      const next =
        typeof identityState?.next === "number" ? identityState.next++ : 0;
      valueId = `${prefix}:${next}`;
      map?.set(value, valueId);
    }
    return valueId || `${prefix}:ephemeral`;
  };

  return stableId;
}
