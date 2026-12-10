import type { Request, Reply } from "../model.js";
import type { RecordNode } from "./discovery.js";
type Any = any;
export function interact(
  request: Extract<
    Request,
    { kind: "highlight" | "pick-start" | "pick-result" | "pick-cancel" }
  >,
  records: RecordNode[],
): Reply {
  const own = (o: Any, k: PropertyKey): Any => {
    try {
      return Object.getOwnPropertyDescriptor(o, k)?.value;
    } catch {
      return undefined;
    }
  };
  // Explicit page interaction commands use an inert, pointer-transparent overlay. The picker
  // intercepts only its single confirming click, then removes every listener and overlay.
  const interactionStore = document.documentElement as Any;
  const pickerKey = "__angularAnatomyPickerState__";
  const clamp = (value: Any, fallback: number, min: number, max: number) =>
    typeof value === "number" && Number.isFinite(value)
      ? Math.max(min, Math.min(max, Math.round(value)))
      : fallback;
  const overlay = (
    rect:
      | DOMRect
      | {
          x: number;
          y: number;
          width?: number;
          height?: number;
          w?: number;
          h?: number;
        },
  ) => {
    const node = document.createElement("div"),
      size = rect as Any;
    const width = size.width ?? size.w ?? 0,
      height = size.height ?? size.h ?? 0;
    node.setAttribute("aria-hidden", "true");
    node.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;left:${Math.round(rect.x)}px;top:${Math.round(rect.y)}px;width:${Math.max(0, Math.round(width))}px;height:${Math.max(0, Math.round(height))}px;border:2px solid #8ab4f8;background:rgba(138,180,248,.12);box-shadow:0 0 0 1px rgba(0,0,0,.55);`;
    document.documentElement.append(node);
    return node;
  };
  const componentAt = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return undefined;
    let match: (typeof records)[number] | undefined;
    for (const record of records)
      if (record.el === target || record.el.contains(target))
        if (!match || record.node.depth >= match.node.depth) match = record;
    return match;
  };
  if (request.kind === "highlight") {
    const target = records.find((record) => record.node.id === request.id);
    if (!target) return { highlighted: false };
    const marker = overlay(target.el.getBoundingClientRect()),
      duration = clamp(request.durationMs, 1200, 250, 5000);
    setTimeout(() => marker.remove(), duration);
    return { highlighted: true };
  }
  if (request.kind === "pick-cancel") {
    const state = own(interactionStore, pickerKey) as Any;
    if (state?.finish) state.finish("cancelled");
    return { picking: "cancelled" };
  }
  if (request.kind === "pick-result") {
    const state = own(interactionStore, pickerKey) as Any;
    if (!state) return { picking: "cancelled" };
    if (state.status === "active") return { picking: "active" };
    const target = state.target as Element | undefined;
    const found = target
      ? records.find((record) => record.el === target)
      : undefined;
    delete interactionStore[pickerKey];
    return found || state.id
      ? { picking: "selected", id: found?.node.id || state.id }
      : { picking: "cancelled" };
  }
  if (request.kind === "pick-start") {
    const previous = own(interactionStore, pickerKey) as Any;
    if (previous?.finish) previous.finish("cancelled");
    const marker = overlay({ x: 0, y: 0, w: 0, h: 0 }),
      state: Any = {
        status: "active",
        target: null,
        marker,
        finish: undefined as Any,
        timer: 0,
      };
    const update = (event: PointerEvent) => {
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
    const complete = (event: MouseEvent) => {
      const match = componentAt(event.target);
      if (!match) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      state.target = match.el;
      state.id = match.node.id;
      state.finish("selected");
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        state.finish("cancelled");
      }
    };
    state.finish = (status: "selected" | "cancelled") => {
      if (state.status !== "active") return;
      state.status = status;
      clearTimeout(state.timer);
      document.removeEventListener("pointermove", update, true);
      document.removeEventListener("click", complete, true);
      document.removeEventListener("keydown", escape, true);
      marker.remove();
      if (status === "cancelled") delete interactionStore[pickerKey];
    };
    state.timer = setTimeout(
      () => state.finish("cancelled"),
      clamp(request.timeoutMs, 15000, 1000, 30000),
    );
    interactionStore[pickerKey] = state;
    document.addEventListener("pointermove", update, true);
    document.addEventListener("click", complete, true);
    document.addEventListener("keydown", escape, true);
    return { picking: "active" };
  }

  throw new Error("Unknown interaction request");
}
