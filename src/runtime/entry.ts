import { collect } from "../collector.js";
import type { Request, Reply } from "../model.js";

/** Build entrypoint. esbuild emits a closed IIFE for inspectedWindow.eval. */
export function run(request: Request): Reply {
  return collect(request);
}
