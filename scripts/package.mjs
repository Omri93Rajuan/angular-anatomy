import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";

const extension = resolve("extension");
const manifest = JSON.parse(
  readFileSync(resolve(extension, "manifest.json"), "utf8"),
);
const required = [
  manifest.devtools_page,
  ...Object.values(manifest.icons),
  "panel.html",
  "panel.css",
  "js/panel.js",
  "js/bridge.js",
  "js/protocol.js",
  "runtime.js",
  "js/visual.js",
  "js/rendering/graph.js",
];
for (const file of required)
  if (!readFileSync(resolve(extension, file)))
    throw Error(`Missing extension asset: ${file}`);

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}
function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit++)
      value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return (value ^ 0xffffffff) >>> 0;
}
function u16(value) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(value);
  return b;
}
function u32(value) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(value >>> 0);
  return b;
}
// Store-only ZIP: no platform dependency and byte-for-byte reproducible release archives.
const included = new Set(
  required.concat([
    "manifest.json",
    "devtools.html",
    "devtools.js",
    "panel.html",
  ]),
);
const entries = files(extension)
  .filter((path) =>
    included.has(relative(extension, path).replaceAll("\\", "/")),
  )
  .sort()
  .map((path) => ({
    name: relative(extension, path).replaceAll("\\", "/"),
    data: readFileSync(path),
  }));
const records = [];
const central = [];
let offset = 0;
for (const { name, data } of entries) {
  const file = Buffer.from(name),
    crc = crc32(data);
  const local = Buffer.concat([
    u32(0x04034b50),
    u16(20),
    u16(0),
    u16(0),
    u16(0),
    u16(0),
    u32(crc),
    u32(data.length),
    u32(data.length),
    u16(file.length),
    u16(0),
    file,
    data,
  ]);
  records.push(local);
  central.push(
    Buffer.concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(data.length),
      u32(data.length),
      u16(file.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      file,
    ]),
  );
  offset += local.length;
}
const directory = Buffer.concat(central);
const archive = Buffer.concat([
  ...records,
  directory,
  u32(0x06054b50),
  u16(0),
  u16(0),
  u16(entries.length),
  u16(entries.length),
  u32(directory.length),
  u32(offset),
  u16(0),
]);
mkdirSync("dist", { recursive: true });
const output = resolve(
  "dist",
  `angular-anatomy-extension-${manifest.version}.zip`,
);
writeFileSync(output, archive);
console.log(
  `Packaged ${manifest.name} ${manifest.version}: ${entries.length} files → ${output}`,
);
