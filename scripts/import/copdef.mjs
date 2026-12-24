// Writes eu/copdef.json: the operands of the 240 COP commands of the EU ROM (plan Phase 3.2).
// Source: scripts/analysis/cop-scan.mjs (static reading of each handler) checked against the code/data log
// (scripts/analysis/cop-observed.mjs), plus plans/mapping/specs/cop-manual.json for the handlers read by hand
// (multiple exits, jump tables, conditions). Names are neutral (`Cop<id>`) until the handlers are understood.
// Operand kinds: `&Code` 2-byte code pointer in the script's bank (goto, branch, resume address), `@Code` 3-byte
// code pointer (actor spawn, long call), `Address` 3-byte data pointer, `Byte`, `Word`. `halt`: the script never
// goes on after the command. Commands whose operand list has no fixed length ($09, $22, $47) take gaia-core list parts
// from cop-manual.json (OQ-006); scripts/import/cop-lists-spec.mjs joins their lists to the code.
// Usage: node --env-file=.env.local scripts/import/copdef.mjs [--dry-run]
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const run = (s) => JSON.parse(execFileSync(process.execPath, [s, '--json'], { encoding: 'utf8', maxBuffer: 1 << 28 }));
const scan = run('scripts/analysis/cop-scan.mjs');
const manual = JSON.parse(readFileSync('plans/mapping/specs/cop-manual.json', 'utf8'));
const hex = (n) => n.toString(16).toUpperCase().padStart(2, '0');
const out = {}, report = [];
for (const s of scan) {
    if (!s.handler) continue;
    const name = `Cop${hex(s.id)}`;
    const m = manual.commands[hex(s.id)];
    if (m) { out[name] = { id: s.id, ...m.def }; report.push(`${hex(s.id)} manual: ${m.why}`); continue; }
    const plus = s.exits.filter((e) => /^\+\d+$/.test(e)).map((e) => +e.slice(1));
    if (plus.length > 1 || s.variable || s.notes.length) throw new Error(`Cop ${hex(s.id)} needs a manual entry: ${s.exits.join(' ')} ${s.notes.join('; ')}`);
    const size = plus.length ? plus[0] : Math.max(0, ...s.reads.map(([p]) => p + 1), ...s.gotos.map((g) => g + 2));
    const starts = new Set([...s.reads.map(([p]) => p), ...s.gotos, ...s.codes, ...s.banks].filter((p) => p < size));
    const kinds = new Map();
    for (const g of [...s.gotos, ...s.codes]) kinds.set(g, s.banks.includes(g + 2) ? '@Code' : '&Code');
    const parts = [];
    for (let p = 0; p < size;) {
        if (kinds.has(p)) { parts.push(kinds.get(p)); p += kinds.get(p) === '@Code' ? 3 : 2; continue; }
        let q = p + 1; while (q < size && !starts.has(q)) q++;
        const n = q - p;
        if (n === 1) parts.push('Byte'); else if (n === 2) parts.push('Word'); else for (let i = 0; i < n; i++) parts.push('Byte');
        p = q;
    }
    const halt = !plus.length && !s.exits.some((e) => e === 'yield') && s.exits.length > 0;
    out[name] = { id: s.id, parts, ...(halt ? { halt: true } : {}) };
}
console.log(`${Object.keys(out).length} commands, ${report.length} from the manual list`);
if (!process.argv.includes('--dry-run')) writeFileSync('eu/copdef.json', JSON.stringify(out, null, 2) + '\n');
