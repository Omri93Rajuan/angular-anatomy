import type { Snapshot, Request } from "../model.js";
import type { discover } from "./discovery.js";
import { captureVisual } from "./visual-capture.js";
export function snapshot(
  request: Extract<Request, { kind: "snapshot" }>,
  discovery: ReturnType<typeof discover>,
): Snapshot {
  const {
    records,
    roots,
    versions,
    version,
    capabilities,
    warnings,
    domFallback,
    scanned,
    truncated,
  } = discovery;
  const status =
    records.length && !domFallback
      ? "ok"
      : roots.length || capabilities.components
        ? "limited"
        : "not-angular";
  if (status === "limited" && !domFallback)
    warnings.push(
      "No inspectable components. Use a development build with debug APIs enabled.",
    );
  const reply: Snapshot = {
    schema: 1,
    status,
    version,
    versions,
    capabilities,
    nodes: records.map((r) => r.node),
    scanned,
    truncated,
    viewport: { w: innerWidth, h: innerHeight },
    warnings: [...new Set(warnings)],
  };
  if (request.visual !== false && records.length)
    reply.visual = captureVisual(records, request.visualBudget);
  return reply;
}
