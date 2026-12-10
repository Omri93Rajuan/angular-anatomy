import { publicAttributes } from "./privacy.js";
export function domInfo(el) {
    const style = getComputedStyle(el);
    // DOM attribute values are application-controlled data. Keep only the two
    // rendering semantics we use; input values, data-* attributes and labels
    // are intentionally never exported across the page boundary.
    const attrs = publicAttributes(el);
    const edge = (prefix) => ["top", "right", "bottom", "left"]
        .map((side) => style.getPropertyValue(`${prefix}-${side}-width`).trim())
        .join(" ");
    return {
        id: el.id || null,
        classes: Array.from(el.classList).slice(0, 30),
        attributes: attrs,
        likelyComponent: el.localName.includes("-") &&
            attrs.some((attribute) => attribute.name.startsWith("_nghost-")),
        box: {
            margin: ["margin-top", "margin-right", "margin-bottom", "margin-left"]
                .map((property) => style.getPropertyValue(property).trim())
                .join(" "),
            border: edge("border"),
            padding: [
                "padding-top",
                "padding-right",
                "padding-bottom",
                "padding-left",
            ]
                .map((property) => style.getPropertyValue(property).trim())
                .join(" "),
            content: `${Math.max(0, el.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) || 0}px × ${Math.max(0, el.getBoundingClientRect().height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) || 0}px`,
        },
    };
}
