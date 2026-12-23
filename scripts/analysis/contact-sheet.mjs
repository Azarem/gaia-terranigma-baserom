// Contact sheets of the warp sweep: tiles artifacts/warp/scene_XXX.png into labelled grids, so a few images show
// many scenes. Analysis only: reads and writes artifacts/warp/ (sheets in artifacts/warp/sheets/).
// Usage: node scripts/analysis/contact-sheet.mjs [cols] [rows] [scale]   (defaults 8 6 0.5)
// Reads and writes 8-bit RGB/RGBA non-interlaced PNGs (what Mesen2 writes) with node:zlib only.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { inflateSync, deflateSync, crc32 } from 'node:zlib';

const dir = resolve('artifacts/warp');
const out = join(dir, 'sheets');
mkdirSync(out, { recursive: true });
const cols = Number(process.argv[2] ?? 8), rows = Number(process.argv[3] ?? 6), scale = Number(process.argv[4] ?? 0.5);

function decode(buf) {
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), ct = buf[25];
    const bpp = ct === 6 ? 4 : 3;
    const idat = [];
    for (let o = 8; o < buf.length;) {
        const len = buf.readUInt32BE(o), type = buf.toString('latin1', o + 4, o + 8);
        if (type === 'IDAT') idat.push(buf.subarray(o + 8, o + 8 + len));
        o += 12 + len;
    }
    const raw = inflateSync(Buffer.concat(idat));
    const px = Buffer.alloc(w * h * 3), stride = w * bpp;
    let prev = Buffer.alloc(stride);
    for (let y = 0; y < h; y++) {
        const f = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
        for (let x = 0; x < stride; x++) {
            const a = x >= bpp ? line[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
            const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
            line[x] = (line[x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255;
        }
        for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) px[(y * w + x) * 3 + k] = line[x * bpp + k];
        prev = line;
    }
    return { w, h, px };
}
function encode(w, h, px) {
    const raw = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
    const chunk = (type, data) => {
        const t = Buffer.concat([Buffer.from(type, 'latin1'), data]);
        const c = Buffer.alloc(4); c.writeUInt32BE(crc32(t) >>> 0);
        const l = Buffer.alloc(4); l.writeUInt32BE(data.length);
        return Buffer.concat([l, t, c]);
    };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// 3x5 hex digits for the labels.
const GLYPH = { 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 7, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 1, 1, 1], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7], A: [7, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [7, 4, 4, 4, 7], D: [6, 5, 5, 5, 6], E: [7, 4, 7, 4, 7], F: [7, 4, 7, 4, 4] };

const files = readdirSync(dir).filter((f) => /^scene_[0-9A-F]+\.png$/.test(f)).sort();
const tw = Math.round(256 * scale), th = Math.round(239 * scale), label = 12;
const per = cols * rows;
for (let s = 0; s * per < files.length; s++) {
    const W = cols * tw, H = rows * (th + label);
    const px = Buffer.alloc(W * H * 3, 40);
    const batch = files.slice(s * per, (s + 1) * per);
    batch.forEach((f, i) => {
        const img = decode(readFileSync(join(dir, f)));
        const ox = (i % cols) * tw, oy = Math.floor(i / cols) * (th + label);
        for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
            const sx = Math.floor(x / scale), sy = Math.floor(y / scale);
            img.px.copy(px, ((oy + label + y) * W + ox + x) * 3, (sy * img.w + sx) * 3, (sy * img.w + sx) * 3 + 3);
        }
        const id = f.slice(6, -4);
        [...id].forEach((ch, k) => GLYPH[ch].forEach((bits, r) => {
            for (let c = 0; c < 3; c++) if (bits & (4 >> c)) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
                const p = ((oy + 1 + r * 2 + dy) * W + ox + 2 + k * 8 + c * 2 + dx) * 3; px[p] = 255; px[p + 1] = 255; px[p + 2] = 0;
            }
        }));
    });
    const name = join(out, `sheet_${batch[0].slice(6, -4)}-${batch.at(-1).slice(6, -4)}.png`);
    writeFileSync(name, encode(W, H, px));
    console.log(name);
}
