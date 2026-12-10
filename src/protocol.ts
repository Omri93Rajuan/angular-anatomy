import type { Detail, Reply, Request, Snapshot } from "./model.js";

/**
 * The inspected page is an untrusted producer. These guards deliberately check
 * only the serialized contract and cap data before the panel touches it.
 */
const MAX_NODES = 2_000;
const MAX_TEXT = 1_024;
const MAX_GRAPH_EDGES = 2_000;

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max = MAX_TEXT): value is string =>
  typeof value === "string" && value.length <= max;
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const id = (value: unknown) => text(value, 160);

export function validateRequest(value: unknown): value is Request {
  if (!object(value) || !text(value.kind, 32)) return false;
  switch (value.kind) {
    case "snapshot":
      return (
        (value.visual === undefined || typeof value.visual === "boolean") &&
        (value.visualBudget === undefined ||
          value.visualBudget === "standard" ||
          value.visualBudget === "expanded")
      );
    case "detail":
      return id(value.id) && typeof value.values === "boolean";
    case "reveal":
      return id(value.id);
    case "highlight":
      return (
        id(value.id) &&
        (value.durationMs === undefined ||
          (finite(value.durationMs) &&
            value.durationMs >= 0 &&
            value.durationMs <= 10_000))
      );
    case "pick-start":
      return (
        value.timeoutMs === undefined ||
        (finite(value.timeoutMs) &&
          value.timeoutMs >= 100 &&
          value.timeoutMs <= 60_000)
      );
    case "pick-result":
    case "pick-cancel":
    case "watch-start":
    case "watch-result":
    case "watch-stop":
      return true;
    default:
      return false;
  }
}

function node(value: unknown): boolean {
  if (!object(value)) return false;
  const rect = value.rect;
  return (
    id(value.id) &&
    (value.kind === "component" || value.kind === "dom") &&
    text(value.name) &&
    text(value.tag, 128) &&
    (value.parent === null || id(value.parent)) &&
    object(rect) &&
    [rect.x, rect.y, rect.w, rect.h].every(finite) &&
    typeof rect.w === "number" &&
    typeof rect.h === "number" &&
    rect.w >= 0 &&
    rect.h >= 0 &&
    Array.isArray(value.directives) &&
    value.directives.length <= 50 &&
    value.directives.every((entry) => text(entry, 256))
  );
}

export function validateSnapshot(value: unknown): value is Snapshot {
  if (!object(value) || value.schema !== 1 || !Array.isArray(value.nodes))
    return false;
  return (
    (value.status === "ok" ||
      value.status === "limited" ||
      value.status === "not-angular") &&
    text(value.version, 256) &&
    value.nodes.length <= MAX_NODES &&
    value.nodes.every(node) &&
    finite(value.scanned) &&
    value.scanned >= 0 &&
    typeof value.truncated === "boolean" &&
    object(value.viewport) &&
    finite(value.viewport.w) &&
    finite(value.viewport.h) &&
    Array.isArray(value.warnings) &&
    value.warnings.length <= 100 &&
    value.warnings.every((warning) => text(warning)) &&
    object(value.capabilities)
  );
}

export function validateDetail(value: unknown): value is Detail {
  if (!object(value) || !id(value.id) || !text(value.name)) return false;
  if (!Array.isArray(value.injectors) || value.injectors.length > 100)
    return false;
  if (
    !object(value.signals) ||
    !Array.isArray(value.signals.nodes) ||
    !Array.isArray(value.signals.edges)
  )
    return false;
  return (
    value.signals.nodes.length <= 400 &&
    value.signals.edges.length <= MAX_GRAPH_EDGES &&
    value.signals.nodes.every(
      (entry) => object(entry) && id(entry.id) && text(entry.name),
    ) &&
    value.signals.edges.every(
      (entry) => object(entry) && id(entry.producer) && id(entry.consumer),
    ) &&
    Array.isArray(value.warnings) &&
    value.warnings.length <= 100
  );
}

export function validateReply(value: unknown): value is Reply {
  if (validateSnapshot(value) || validateDetail(value)) return true;
  if (!object(value)) return false;
  if (
    typeof value.revealed === "boolean" ||
    typeof value.highlighted === "boolean"
  )
    return true;
  if (
    typeof value.watching === "boolean" &&
    finite(value.revision) &&
    value.revision >= 0
  )
    return true;
  return (
    (value.picking === "active" ||
      value.picking === "selected" ||
      value.picking === "cancelled") &&
    (value.id === undefined || id(value.id))
  );
}
