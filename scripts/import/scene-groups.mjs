// Writes eu/groups.json from plans/mapping/specs/scene-groups.json (place groups as hex id ranges) and the
// scene list of the EU ROM (map metadata table 0x6959C, banners as in scripts/analysis/scene-list.mjs).
// Scene keys: <banner>_<id> in snake case, or scene_<id> where the scene shows no banner. Every scene id with a
// metadata entry lands in exactly one group; ids no range covers go to "unsorted". Overlaps are an error.
// Usage: node --env-file-if-exists=.env.local scripts/import/scene-groups.mjs [--dry-run]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rom = readFileSync(resolve(process.env.ROM_PATH || 'rebuilt/GaiaLabs-Terranigma.smc'));
const spec = JSON.parse(readFileSync(resolve('plans/mapping/specs/scene-groups.json'), 'utf8'));
const hex = (n) => n.toString(16).toUpperCase().padStart(3, '0');

// Banners: $FF <EU text> $D4 in the scene's sprite placement data (tables 0x28000 and 0x38000).
const PUNCT = { 0x20: ' ', 0x7f: '.', 0x76: "'", 0x7c: '-' };
const dec = (b) => (b >= 0x21 && b <= 0x3a) || (b >= 0x41 && b <= 0x5a) ? String.fromCharCode(b + 0x20) : b >= 0x63 && b <= 0x6c ? String(b - 0x63) : PUNCT[b] ?? null;
function banner(id) {
    for (const base of [0x28000, 0x38000]) {
        const bank = base & 0xff0000, ptr = (i) => rom.readUInt16LE(base + 2 * i), p = ptr(id);
        if (!p) continue;
        let next = 0x10000;
        for (let i = 0; i < 1110; i++) { const v = ptr(i); if (v > p && v < next) next = v; }
        for (let k = bank | p; k < (bank | next); k++) {
            if (rom[k] !== 0xff) continue;
            let t = '', j = k + 1;
            for (; j < (bank | next) && t.length < 40; j++) { const c = dec(rom[j]); if (c == null) break; t += c; }
            if (rom[j] === 0xd4 && t.length >= 3) return t;
        }
    }
    return null;
}

const scenes = [];
for (let id = 0; id < 0x450; id++) {
    const o = 0x6959c + 3 * id;
    if ((rom[o] | (rom[o + 1] << 8) | (rom[o + 2] << 16)) !== 2) scenes.push(id);
}

const owner = new Map();
const errors = [];
for (const g of spec.groups) for (const r of g.ranges) {
    const [a, b = a] = r.split('-').map((x) => parseInt(x, 16));
    for (const id of scenes) if (id >= a && id <= b) {
        if (owner.has(id)) errors.push(`$${hex(id)} in ${owner.get(id)} and ${g.group}`); else owner.set(id, g.group);
    }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const out = {};
for (const g of spec.groups) out[g.group] = { prefix: g.prefix, description: g.description, scenes: {} };
let named = 0;
for (const id of scenes) {
    const g = owner.get(id) ?? 'unsorted';
    const b = banner(id);
    if (b) named++;
    const stem = b ? b.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') : 'scene';
    out[g].scenes[`${stem}_${hex(id).toLowerCase()}`] = { id, description: b ? `Banner "${b}"` : 'No banner' };
}
const counts = Object.entries(out).map(([k, v]) => `${k} ${Object.keys(v.scenes).length}`);
console.log(`${scenes.length} scenes in ${Object.keys(out).length} groups (${named} with a banner name): ${counts.join(', ')}`);
if (!process.argv.includes('--dry-run')) writeFileSync(resolve('eu/groups.json'), JSON.stringify(out, null, 4) + '\n');
