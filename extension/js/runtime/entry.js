import { collect } from "../collector.js";
/** Build entrypoint. esbuild emits a closed IIFE for inspectedWindow.eval. */
export function run(request) {
    return collect(request);
}
