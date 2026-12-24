// OQ-006: COP $09, $22 and $47 take operand lists of no fixed length (gaia-core copdef list parts). The census cut
// each Code part right after such a COP, so its list sits at the start of the Binary part that follows. This writes
// plans/mapping/specs/cop-lists.json, a `npm run blocks` spec that splits the list off that Binary part and joins it
// to the Code part.
// Two steps, because the blocks tool needs the current project to rebuild:
//   1. (copdef still without lists) node scripts/import/cop-lists-spec.mjs: writes the spec and types each list start
//      Binary in eu/types.json, so the joined list stays bytes under the old copdef; then npm run blocks.
//   2. node scripts/import/copdef.mjs (cop-manual.json has the lists), then
//      node scripts/import/cop-lists-spec.mjs --finish: removes those types; the COPs now read their lists.
// List lengths (handlers $80:8695, $80:8CD8, $80:963A): $09 = Words up to one with bit 15 set or the top four bits
// clear, then a code pointer; $47 = the same Words; $22 = low byte, high byte, a code pointer per index.
// Usage: node --env-file=.env.local scripts/import/cop-lists-spec.mjs [--finish] [--dry-run]
import { readFileSync, writeFileSync } from 'node:fs';

const specPath = 'plans/mapping/specs/cop-lists.json', typesPath = 'eu/types.json';
const dry = process.argv.includes('--dry-run');
const types = JSON.parse(readFileSync(typesPath, 'utf8'));
const writeTypes = () => { if (!dry) writeFileSync(typesPath, '{\n' + Object.keys(types).sort((a, b) => a - b).map((k) => `    "${k}": "${types[k]}"`).join(',\n') + '\n}\n'); };

if (process.argv.includes('--finish')) {
    const spec = JSON.parse(readFileSync(specPath, 'utf8'));
    let n = 0;
    // the list starts where the joined part did: its name carries the file offset (binary_XXXXXX)
    for (const o of spec) {
        const m = o.op === 'join-parts' && /_([0-9A-F]{6})$/.exec(o.with);
        if (m && types[parseInt(m[1], 16)] === 'Binary') { delete types[parseInt(m[1], 16)]; n++; }
    }
    writeTypes();
    console.log(`${n} list types removed from ${typesPath}`);
    process.exit(0);
}

const rom = readFileSync(process.env.ROM_PATH);
const blocks = JSON.parse(readFileSync('eu/blocks.json', 'utf8'));
const parts = [];
for (const g of Object.values(blocks)) for (const b of Object.values(g)) for (const [name, p] of Object.entries(b.parts ?? {})) parts.push({ name, ...p });
parts.sort((a, b) => a.start - b.start);
const hex = (n) => n.toString(16).toUpperCase().padStart(6, '0');
const word = (a) => rom[a] | (rom[a + 1] << 8);
const until = (a) => { for (let n = 2; n <= 512; n += 2) { const v = word(a + n - 2); if ((v & 0x8000) || !(v & 0xf000)) return n; } return null; };
const length = {
    0x09: (a) => { const n = until(a); return n && n + 2; },
    0x47: until,
    0x22: (a) => (rom[a + 1] >= rom[a] ? 2 + 2 * (rom[a + 1] - rom[a] + 1) : null),
};
const ops = [], skipped = [];
let added = 0;
for (let i = 0; i + 1 < parts.length; i++) {
    const p = parts[i], q = parts[i + 1];
    if (p.type !== 'Code' || rom[p.end - 2] !== 0x02 || !length[rom[p.end - 1]]) continue;
    const n = length[rom[p.end - 1]](p.end);
    if (!n || q.start !== p.end || q.type !== 'Binary' || p.end + n > q.end) { skipped.push(`${p.name}: next ${q.name} ${q.type}, list ${n}`); continue; }
    if (!q.name.endsWith(hex(q.start))) { skipped.push(`${p.name}: next part ${q.name} is not named by its offset`); continue; }
    if (p.end + n < q.end) ops.push({ op: 'split-part', part: q.name, at: p.end + n, name: `binary_${hex(p.end + n)}` });
    ops.push({ op: 'join-parts', part: p.name, with: q.name, type: 'Code' });
    if (types[p.end] !== 'Binary') { types[p.end] = 'Binary'; added++; }
}
if (!dry) writeFileSync(specPath, JSON.stringify(ops, null, 1) + '\n');
writeTypes();
console.log(`${ops.filter((o) => o.op === 'join-parts').length} lists joined, ${added} list starts typed Binary; ${skipped.length} skipped`);
for (const s of skipped) console.log('  ' + s);
