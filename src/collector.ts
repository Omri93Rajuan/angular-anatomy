import type { Request, Reply } from "./model.js";
import { angularDebug } from "./runtime/angular-debug.js";
import { discover } from "./runtime/discovery.js";
import { snapshot } from "./runtime/snapshot.js";
import { inspectDetail } from "./runtime/detail.js";
import { interact } from "./runtime/interactions.js";
import { dispatchWatch } from "./runtime/mutation-observer.js";
export function collect(request: Request): Reply {
  if (
    !request ||
    typeof request !== "object" ||
    (request as Request & { schema?: number }).schema !== 1
  )
    throw new Error("Invalid inspection request.");
  const watch = dispatchWatch(request);
  if (watch) return watch;
  if (request.kind === "pick-cancel" || request.kind === "pick-result")
    return interact(request, []);
  const debug = angularDebug();
  const discovery = discover(debug);
  if (request.kind === "snapshot") return snapshot(request, discovery);
  if (request.kind === "highlight" || request.kind === "pick-start")
    return interact(request, discovery.records);
  if (
    request.kind === "watch-start" ||
    request.kind === "watch-result" ||
    request.kind === "watch-stop"
  )
    throw new Error("Watch request was not handled.");
  const selected = discovery.records.find(
    (record) => record.node.id === request.id,
  );
  if (request.kind === "reveal") {
    selected?.el.scrollIntoView({
      block: "center",
      inline: "nearest",
      behavior: "instant",
    });
    return { revealed: !!selected };
  }
  return inspectDetail(request, selected, debug);
}
