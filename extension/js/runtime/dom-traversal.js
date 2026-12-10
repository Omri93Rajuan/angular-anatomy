/** Add light DOM and open shadow DOM in document order to a LIFO walk. */
export function pushDescendants(stack, element, path, parent, version) {
    for (let index = element.children.length - 1; index >= 0; index--)
        stack.push({
            el: element.children[index],
            id: `${path}.${index}`,
            parent,
            version,
        });
    const shadow = element.shadowRoot?.children;
    if (shadow)
        for (let index = shadow.length - 1; index >= 0; index--)
            stack.push({
                el: shadow[index],
                id: `${path}.s${index}`,
                parent,
                version,
            });
}
