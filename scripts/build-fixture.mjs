import { mkdirSync, copyFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
const major = Number(process.argv[2]);
if (![12, 14, 15, 16, 17, 18, 19, 20, 21, 22].includes(major))
  throw Error("Pass a supported fixture major.");
const cwd = resolve("fixtures/.generated");
mkdirSync(cwd, { recursive: true });
copyFileSync("fixtures/real.mjs", `${cwd}/app.mjs`);
writeFileSync(
  `${cwd}/package.json`,
  JSON.stringify({ private: true, type: "module" }),
);
const zone =
  major <= 14
    ? "0.11"
    : major <= 15
      ? "0.12"
      : major === 16
        ? "0.13"
        : major <= 18
          ? "0.14"
          : "0.15";
const pkgs = [
  "core",
  "common",
  "compiler",
  "platform-browser",
  "platform-browser-dynamic",
].map((x) => `@angular/${x}@${major}`);
const run = (cmd, args) => {
  const p = spawnSync(cmd, args, { cwd, stdio: "inherit" });
  if (p.status !== 0) throw Error(`${cmd} failed`);
};
run("npm", [
  "install",
  "--no-audit",
  "--no-fund",
  "--legacy-peer-deps",
  ...pkgs,
  `zone.js@${zone}`,
  "rxjs@7.8.2",
  "tslib@2.8.1",
  "esbuild@0.25.12",
]);
run("./node_modules/.bin/esbuild", [
  "app.mjs",
  "--bundle",
  "--platform=browser",
  "--format=iife",
  "--outfile=bundle.js",
  "--log-level=warning",
]);
writeFileSync(
  `${cwd}/index.html`,
  '<!doctype html><html><head><meta charset="utf-8"><style>app-root,app-child{display:block;padding:12px}</style></head><body><app-root></app-root><script src="bundle.js"></script></body></html>',
);
