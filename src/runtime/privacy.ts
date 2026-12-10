/** A marked subtree is excluded from metadata and visual collection. */
export function isPrivate(element: Element): boolean {
  return element.closest("[data-anatomy-private]") !== null;
}

/** Only structural semantics cross the inspected-page boundary. */
export function publicAttributes(element: Element) {
  return Array.from(element.attributes)
    .filter((attribute) =>
      ["role", "type"].includes(attribute.name.toLowerCase()),
    )
    .slice(0, 2)
    .map((attribute) => ({
      name: attribute.name,
      value:
        attribute.value.toLowerCase() === "password"
          ? "password"
          : attribute.value.slice(0, 40),
    }));
}
