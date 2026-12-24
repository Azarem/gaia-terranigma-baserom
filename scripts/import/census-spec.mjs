// Phase 3.4 code census: turns a Mesen code/data log into a `npm run blocks` spec that cuts the Binary parts of
// eu/blocks.json at every executed run and types the runs as Code, and writes the M/X state at the start of each run
// and at every executed jump target and routine entry to eu/overrides.json (the CDL flags of the opcode there: 0x20 = M 8-bit, 0x10 = X 8-bit).
// Runs: bytes the log marks as code; two runs in one 32 KB page are joined across the operands of a COP that ran (the gap
// starts right after an executed COP opcode and id byte, and has the size eu/copdef.json gives that id) or across a gap of
// at most --gap bytes that were never touched (branches not taken). Data the code read stays out of the Code parts.
// The header $C0:FFB0-$FFFF stays out. A run that crosses a part border is cut there. Read the spec before applying it:
//   node --env-file=.env.local scripts/import/census-spec.mjs artifacts/cdl/warp-all.cdl [--gap=8] [--dry-run]
//   npm run blocks -- plans/mapping/specs/phase3-census.json --dry-run
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const arg = (k, d) => Number(process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d);
const cdl = readFileSync(process.argv[2]);
if (cdl.toString('latin1', 0, 5) !== 'CDLv2') throw new Error('not a Mesen2 CDLv2 file');
const f = cdl.subarray(9);
const gapU = arg('gap', 8);
const rom = readFileSync(process.env.ROM_PATH);
const copdef = JSON.parse(readFileSync('eu/copdef.json', 'utf8'));
const copSize = {};
const SIZE = { Byte: 1, Word: 2, '&Code': 2, '@Code': 3, Address: 3 };
for (const d of Object.values(copdef)) copSize[d.id] = (d.halt && !d.parts.length) || d.parts.some((t) => typeof t !== 'string') ? null : d.parts.reduce((a, t) => a + SIZE[t], 0); // a list part (OQ-006): size per site, not joined here
const copOperands = (end) => { // operand size of a COP whose opcode and id end the run at end-2, end-1; null if none
    if (rom[end - 2] !== 0x02 || !starts.has(end - 2)) return null;
    const id = rom[end - 1], d = Object.values(copdef).find((x) => x.id === id);
    if (!d || copSize[id] == null) return null;
    let n = copSize[id];
    for (const c of d.conditions ?? []) if (rom[end + c.offset] === c.value) n = c.parts.reduce((a, t) => a + SIZE[t], 0);
    return n;
};
const copGap = (end, len) => copOperands(end) === len;
const HEADER = [0xffb0, 0x10000];
const hex = (n) => n.toString(16).toUpperCase().padStart(6, '0');

const OPL = '11c111110m0022231111111102002223213111110m0022231111111102002223011121110m0022231111211102003223012111110m0022231111111102002223112111110m0022231111111102002223x1x111110m0022231111111102002223x11111110m0022231111111102002223x11111110m0022231111211102002223';
// (indexed by opcode; generated from the addressing modes of scripts/analysis/disasm.mjs)
let runs = [], s = -1;
for (let i = 0; i <= f.length; i++) {
    const c = i < f.length && (f[i] & 1) && !(i >= HEADER[0] && i < HEADER[1]);
    if (c && s < 0) s = i;
    if (!c && s >= 0) { runs.push([s, i]); s = -1; }
}
// Instruction starts inside the executed runs (so a byte $02 that is an operand is not taken for a COP).
const starts = new Set();
for (const [a0, b0] of runs) { let a = a0; while (a < b0) { starts.add(a); a += instrLen(a, !!(f[a] & 0x20), !!(f[a] & 0x10)); } }
const merged = [];
for (const r of runs) {
    const last = merged.at(-1);
    if (last && (r[0] >> 15) === ((last[1] - 1) >> 15)) {
        const g = f.subarray(last[1], r[0]);
        if (copGap(last[1], g.length) || (g.every((b) => b === 0) && g.length <= gapU)) { last[1] = r[1]; continue; }
    }
    merged.push([...r]);
}
// A run that ends with a COP whose script went on elsewhere (goto, wait) still owns the COP's operands.
for (const r of merged) { const n = copOperands(r[1]); if (n) r[1] = Math.min(r[1] + n, (r[1] & ~0x7fff) + 0x8000); }
for (let i = merged.length - 1; i > 0; i--) if (merged[i][0] < merged[i - 1][1]) { merged[i - 1][1] = Math.max(merged[i - 1][1], merged[i][1]); merged.splice(i, 1); }
// Each run must end on an instruction border: walk it instruction by instruction (M/X from the log's flags at each
// executed opcode, the last known state elsewhere; COP operands from eu/copdef.json) and extend it over the last one.
// Operand bytes per opcode: 'm'/'x' = immediate sized by M/X, 'c' = COP.
function instrLen(at, m, x) {
    const k = OPL[rom[at]];
    if (k === 'm') return m ? 2 : 3;
    if (k === 'x') return x ? 2 : 3;
    if (k === 'c') { const n = copOperands(at + 2); return 2 + (n ?? 0); }
    return 1 + Number(k);
}
for (const r of merged) {
    let m = true, x = true;
    let a = r[0];
    while (a < r[1]) {
        if (f[a] & 1) { m = !!(f[a] & 0x20); x = !!(f[a] & 0x10); }
        if (!(f[a] & 1) && (f[a] & 2)) { a++; continue; } // data inside the run (COP operands already counted)
        a += instrLen(a, m, x);
    }
    if (a > r[1]) r[1] = Math.min(a, (r[1] - 1 & ~0x7fff) + 0x8000);
}
for (let i = merged.length - 1; i > 0; i--) if (merged[i][0] < merged[i - 1][1]) { merged[i - 1][1] = Math.max(merged[i - 1][1], merged[i][1]); merged.splice(i, 1); }
// Branch targets that census-types.mjs typed Code (and branchTargets of --targets=<json>) (code never executed but reached by a branch) become Code parts that
// run to the next part border, and leave eu/types.json: the blocks tool rebuilds the project before the change, and a
// Code type inside the all-Binary baseline decodes data.
const overrides = JSON.parse(readFileSync('eu/overrides.json', 'utf8'));
const typesPath = 'eu/types.json', typesJson = JSON.parse(readFileSync(typesPath, 'utf8'));
const targetsArg = process.argv.find((a) => a.startsWith('--targets='))?.slice(10);
const targetSpec = targetsArg ? JSON.parse(readFileSync(targetsArg, 'utf8')) : {};
const extra = [...Object.entries(typesJson).filter(([, v]) => v === 'Code').map(([k]) => +k), ...(targetSpec.branchTargets ?? []).map((h) => parseInt(h, 16))];
for (const k of extra) delete typesJson[k];
// Cut at 32 KB pages (a part may not cross one).
const pieces = [];
for (const [a, b] of merged) for (let x = a; x < b;) { const y = Math.min(b, (x & ~0x7fff) + 0x8000); pieces.push([x, y]); x = y; }

// Simulate the parts to name the cuts.
const blocks = JSON.parse(readFileSync('eu/blocks.json', 'utf8'));
const parts = [];
for (const g of Object.values(blocks)) for (const blk of Object.values(g)) for (const [name, p] of Object.entries(blk.parts ?? { [Object.keys(blk)[0]]: blk })) parts.push({ name, start: p.start, end: p.end, type: p.type });
const ops = [];
let typed = 0, bytes = 0, skipped = [];
for (const x of extra) { const q = pieces.find(([a, b]) => a < x && x < b); if (q) { pieces.push([x, q[1]]); q[1] = x; } } // a branch target inside a part starts its own part (the decode before it may not end on it)
for (const x of extra) if (!pieces.some(([a, b]) => a <= x && x < b)) { const nxt = Math.min((x & ~0x7fff) + 0x8000, ...pieces.filter(([a]) => a > x).map(([a]) => a)); pieces.push([x, nxt]); }
// Pointer targets that code refers to but the log never ran (pointerTargets of --targets=<json>: COP
// handlers and table entries never reached by the sweeps). Retyping their callers renames binary_X to code_X, so they
// become Code parts too: a linear walk from the target with 16-bit M and X to the first RTS, RTL, RTI, JMP, JML, BRA or
// BRL, stopping before bytes the log saw or another part. The byte-exact test checks the result.
const targets = (targetSpec.pointerTargets ?? []).map((h) => parseInt(h, 16));
const EXIT = new Set([0x60, 0x6b, 0x40, 0x4c, 0x5c, 0x6c, 0x7c, 0xdc, 0x80, 0x82]);
let swept = 0;
for (const x of targets) {
    if (pieces.some(([a, b]) => a <= x && x < b)) continue;
    if (f[x] & 3) { skipped.push(`${hex(x)} target: the log saw it (flags ${f[x]})`); continue; }
    const page = (x & ~0x7fff) + 0x8000, nxt = Math.min(page, ...pieces.filter(([a]) => a > x).map(([a]) => a));
    let a = x, ok = false;
    while (a < nxt) {
        if (a > x && (f[a] & 3)) { ok = true; break; } // runs into code or data the log saw
        starts.add(a);
        const op = rom[a]; a += instrLen(a, false, false);
        if (EXIT.has(op)) { ok = true; break; }
    }
    if (a === nxt && nxt < page) ok = true; // falls through into the next Code part
    if (!ok || a > nxt) { skipped.push(`${hex(x)} target: no exit before ${hex(nxt)}`); continue; }
    pieces.push([x, a]); overrides[x] = { ...(overrides[x] ?? {}), M: 0, X: 0 }; swept++;
}
// keepRanges of --targets=<json> {X: Y}: data at X..Y inside a Code part (census-types.mjs typed X Binary there, and
// its label would read code_X): the Code part is cut around it, so X..Y is a Binary part named binary_X.
let typesChanged = false;
const rangeEnds = [];
for (const [h, e] of Object.entries(targetSpec.keepRanges ?? {})) {
    const x = parseInt(h, 16), y = parseInt(e, 16), q = pieces.find(([a, b]) => a <= x && x < b);
    if (!q) continue;
    const end = q[1];
    q[1] = x;
    rangeEnds.push(y); // the data ends in a part border even where the code part ended there
    if (y < end) { pieces.push([y, end]); overrides[y] = { ...(overrides[y] ?? {}), M: (f[y] & 0x20) ? 1 : 0, X: (f[y] & 0x10) ? 1 : 0 }; }
    for (const k of Object.keys(typesJson)) if (+k >= x && +k < y) { delete typesJson[k]; typesChanged = true; }
}
for (let i = pieces.length - 1; i >= 0; i--) if (pieces[i][0] >= pieces[i][1]) pieces.splice(i, 1);
pieces.sort((p, q) => p[0] - q[0]);
// A cut at a data label the current extraction already has (a pointer target, e.g. a COP handler in the table at
// $80:83B2) keeps that label as the part name: the blocks tool keeps every label (rename later with npm run names).
const known = new Set();
const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const q = join(d, e.name); if (e.isDirectory()) walk(q); else if (q.endsWith('.asm')) for (const m of readFileSync(q, 'utf8').matchAll(/^binary_([0-9A-F]{6})\b/gm)) known.add(m[1]); } };
walk('extracted');
const cutName = (kind, at) => known.has(hex(at)) ? `binary_${hex(at)}` : `${kind}_${hex(at)}`;
for (const [a0, b0] of pieces) {
    for (let a = a0; a < b0;) {
        const p = parts.find((q) => q.start <= a && a < q.end);
        if (!p) { skipped.push(`${hex(a)} outside every part`); break; }
        const b = Math.min(b0, p.end);
        if (p.type !== 'Binary') { skipped.push(`${hex(a)}-${hex(b)} in ${p.type} part ${p.name}`); a = b; continue; }
        let cur = p;
        if (a > p.start) {
            const name = cutName('code', a);
            ops.push({ op: 'split-part', part: p.name, at: a, name });
            cur = { name, start: a, end: p.end, type: 'Binary' };
            p.end = a; parts.push(cur);
        }
        if (b < cur.end) {
            const name = cutName('binary', b);
            ops.push({ op: 'split-part', part: cur.name, at: b, name });
            parts.push({ name, start: b, end: cur.end, type: 'Binary' });
            cur.end = b;
        }
        ops.push({ op: 'type', part: cur.name, type: 'Code', labels: 'new' });
        cur.type = 'Code';
        overrides[a] = { ...(overrides[a] ?? {}), M: (f[a] & 0x20) ? 1 : 0, X: (f[a] & 0x10) ? 1 : 0 };
        typed++; bytes += b - a; a = b;
    }
}
// keepLabels of --targets=<json>: data the code refers to whose label would turn from binary_X into code_X (the
// referring instruction is now Code); a Binary part named binary_X keeps it.
let kept = 0;
for (const h of [...(targetSpec.keepLabels ?? []), ...rangeEnds.map(hex)]) {
    const at = parseInt(h, 16), p = parts.find((q) => q.start <= at && at < q.end);
    if (!p || p.type !== 'Binary' || p.start === at) continue;
    const name = cutName('binary', at);
    ops.push({ op: 'split-part', part: p.name, at, name });
    parts.push({ name, start: at, end: p.end, type: 'Binary' }); p.end = at; kept++;
}
// M/X also at every executed jump target and routine entry (CDL 0x04 / 0x08): handlers reached through tables and
// branches from code that changed M or X start with the state the log saw.
let entries = 0;
// The same after every executed JSR/JSL/JSR (a,X): a routine may return with another M or X (gaia-core keeps the state
// across a call).
const setMX = (i) => { overrides[i] = { ...(overrides[i] ?? {}), M: (f[i] & 0x20) ? 1 : 0, X: (f[i] & 0x10) ? 1 : 0 }; entries++; };
for (const [a, b] of merged) for (let i = a; i < b; i++) {
    if (!(f[i] & 1) || !starts.has(i)) continue;
    if (f[i] & 0x0c) setMX(i);
    if ([0x20, 0x22, 0xfc].includes(rom[i])) { const n = i + instrLen(i, true, true); if (n < b && (f[n] & 1) && starts.has(n)) setMX(n); }
}
console.log(`${runs.length} runs, ${merged.length} after joining, ${typed} Code parts (${extra.length} branch targets, ${swept} pointer targets, ${kept} kept data labels), ${bytes} bytes; ${ops.length} operations`);
if (skipped.length) console.log(`skipped: ${skipped.join('; ')}`);
if (!process.argv.includes('--dry-run')) {
    writeFileSync('plans/mapping/specs/phase3-census.json', JSON.stringify(ops, null, 1) + '\n');
    if (extra.length || typesChanged) writeFileSync(typesPath, '{\n' + Object.keys(typesJson).sort((a, b) => a - b).map((k) => `    "${k}": "${typesJson[k]}"`).join(',\n') + '\n}\n');
    writeFileSync('eu/overrides.json', JSON.stringify(Object.fromEntries(Object.entries(overrides).sort((x, y) => x[0] - y[0])), null, 2) + '\n');
}
