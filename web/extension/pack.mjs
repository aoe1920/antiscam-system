import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));

export const ZIP_FILE = join(here, "..", "public", "downloads", "smartguard-extension.zip");

const PAGES = ["manifest.json", "popup.html", "warning.html", "ext.css"];
const NOT_SHIPPED = /\.(test|d)\.ts$|^testStore\.ts$/;
// 1 January 2026: the same source always gives the same file.
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(data) {
  let c = 0xffffffff;
  for (const byte of data) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files) {
  const parts = [];
  const index = [];
  let offset = 0;
  for (const { name, data } of files) {
    const path = Buffer.from(name, "utf8");
    const packed = deflateRawSync(data, { level: 9 });
    const head = Buffer.alloc(26);
    head.writeUInt16LE(20, 0);
    head.writeUInt16LE(8, 4);
    head.writeUInt16LE(DOS_DATE, 8);
    head.writeUInt32LE(crc32(data), 10);
    head.writeUInt32LE(packed.length, 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt16LE(path.length, 22);
    parts.push(Buffer.from("PK\x03\x04"), head, path, packed);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    index.push(Buffer.from("PK\x01\x02\x14\x00"), head, tail, path);
    offset += 4 + head.length + path.length + packed.length;
  }
  const directory = Buffer.concat(index);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(files.length, 4);
  end.writeUInt16LE(files.length, 6);
  end.writeUInt32LE(directory.length, 8);
  end.writeUInt32LE(offset, 12);
  return Buffer.concat([...parts, directory, Buffer.from("PK\x05\x06"), end]);
}

function shippedFiles() {
  const icons = readdirSync(join(here, "icons")).filter((name) => name.endsWith(".png"));
  const scripts = readdirSync(join(here, "src")).filter((name) => name.endsWith(".ts") && !NOT_SHIPPED.test(name));
  return [
    ...PAGES,
    ...icons.map((name) => `icons/${name}`),
    ...scripts.map((name) => `dist/${name.replace(/\.ts$/, ".js")}`),
  ].sort();
}

export function packExtension(target = ZIP_FILE) {
  const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
  execFileSync(process.execPath, [tsc, "-p", join(here, "tsconfig.build.json")], { stdio: "inherit" });
  const files = shippedFiles().map((name) => ({ name, data: readFileSync(join(here, name)) }));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, zip(files));
  return files.map((file) => file.name);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const names = packExtension();
  console.log(`Packed ${names.length} files into ${ZIP_FILE}`);
}
