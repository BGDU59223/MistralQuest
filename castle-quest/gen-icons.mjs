import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

const PX = [
  "................",
  "........RR......",
  "........RR......",
  ".......P........",
  ".S.S..SSSS..S.S.",
  ".SSS..SYYS..SSS.",
  ".SYS..SSSS..SYS.",
  ".SSS..SSSS..SSS.",
  ".SSS..SSSS..SSS.",
  ".SSSSSSSSSSSSSS.",
  ".SSSSSSSSSSSSSS.",
  ".SSSS.WWWW.SSSS.",
  ".SSSS.WWWW.SSSS.",
  ".SSSS.WWWW.SSSS.",
  ".SSSSSSSSSSSSSS.",
  "................"
];
PX.forEach((r, i) => { if (r.length !== 16) throw new Error("ligne " + i + " = " + r.length + " colonnes"); });

const COLORS = { ".": [34, 24, 49, 255], S: [154, 163, 178, 255], Y: [255, 213, 74, 255], W: [74, 50, 32, 255], R: [224, 74, 51, 255], P: [107, 90, 65, 255] };

function renderBase(scale) {
  const size = 16 * scale;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  let o = 0;
  for (let y = 0; y < size; y++) {
    raw[o++] = 0;
    for (let x = 0; x < size; x++) {
      const ch = PX[Math.floor(y / scale)][Math.floor(x / scale)];
      const c = COLORS[ch];
      raw[o++] = c[0]; raw[o++] = c[1]; raw[o++] = c[2]; raw[o++] = c[3];
    }
  }
  return raw;
}

function renderNearest(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  let o = 0;
  for (let y = 0; y < size; y++) {
    raw[o++] = 0;
    for (let x = 0; x < size; x++) {
      const ch = PX[Math.floor(y * 16 / size)][Math.floor(x * 16 / size)];
      const c = COLORS[ch];
      raw[o++] = c[0]; raw[o++] = c[1]; raw[o++] = c[2]; raw[o++] = c[3];
    }
  }
  return raw;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(raw, size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

for (const size of [180, 192, 512]) {
  const file = join(HERE, "icon-" + size + ".png");
  writeFileSync(file, png(renderNearest(size), size));
  console.log("icone ecrite :", file);
}
