import { build } from "esbuild";

await build({
  entryPoints: ["src/runtime/entry.ts"],
  bundle: true,
  format: "iife",
  globalName: "__AngularAnatomyRuntime",
  platform: "browser",
  target: ["chrome109"],
  outfile: "extension/runtime.js",
  legalComments: "none",
  minify: false,
});
