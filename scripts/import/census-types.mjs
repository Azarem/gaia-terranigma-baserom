// Phase 3.4 census helper, after the Code parts of plans/mapping/specs/phase3-census.json are in place (from Brain Lord's
// census-cdl-fix.mjs). Code discovery follows references out of the executed code into Binary parts and decodes what it
// finds there; a wrong reference makes it decode data. Each pass runs `npm run extract:lt` and types as Binary
// (eu/types.json) the start of every discovered label that the log never executed and that holds an opcode real
// code cannot have here: a COP id without a handler (`COP #$nn`), WDM, STP or BRK. When none is left, one pass also types
// Binary every never-executed label that executed code does not reach through branches, jumps and calls. Then it runs
// `npm test`; a stop on an unknown COP names the label, which is typed the same way; a stop on a branch into Binary
// ("Invalid relative operand loc_X") types X as Code. Binary keeps the bytes, so a wrong
// decision hides code and never changes the ROM. Every decision goes to plans/mapping/phase3-census-types.md.
// Writes eu/types.json and that log in the current folder: run it in a copy of the project, then copy the results.
// Usage: node --env-file=.env.local <repo>/scripts/import/census-types.mjs <file.cdl> [--max=N] [--no-unreached]
import { readFileSync, writeFileSync, appendFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';

const f = readFileSync(process.argv[2]).subarray(9);
const max = +(process.argv.find((a) => a.startsWith('--max='))?.slice(6) ?? 30);
const logPath = 'plans/mapping/phase3-census-types.md';
if (!existsSync(logPath)) writeFileSync(logPath, '# Phase 3 census: starts typed Binary\n\nWritten by `scripts/import/census-types.mjs`.\n\n| Offset | Hex | File | Why |\n|---|---|---|---|\n');
const hex = (n) => n.toString(16).toUpperCase().padStart(6, '0');
const run = (cmd) => { try { return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 }); } catch (e) { return (e.stdout ?? '') + (e.stderr ?? ''); } };
const files = () => { const r = []; const w = (d) => { for (const e of readdirSync(d)) { const p = join(d, e); statSync(p).isDirectory() ? w(p) : p.endsWith('.asm') && r.push(p); } }; w('extracted'); return r; };
const setTypes = (list, type = 'Binary') => {
    const t = JSON.parse(readFileSync('eu/types.json', 'utf8'));
    for (const a of list) t[a] = type;
    const keys = Object.keys(t).sort((a, b) => a - b);
    writeFileSync('eu/types.json', '{\n' + keys.map((k) => `    "${k}": "${t[k]}"`).join(',\n') + '\n}\n');
};
const FLOWREF = /(?:loc|code)_([0-9A-F]{6})\b(?!\+)/g;
const LABEL = /^(\w+) \{/, OP = /^\s+([A-Z]{3})\b([^;]*);\s*\{(\d+)\}/;
let unreachedPass = !process.argv.includes('--no-unreached');

for (let i = 0; i < max; i++) {
    run('npm run extract:lt');
    const codeTyped = new Set(Object.entries(JSON.parse(readFileSync('eu/types.json', 'utf8'))).filter(([, v]) => v === 'Code').map(([k]) => +k));
    const found = new Map(), labels = [], edges = [];
    for (const p of files()) {
        let label = null, first = null, rec = null;
        for (const line of readFileSync(p, 'utf8').split('\n')) {
            const l = LABEL.exec(line);
            if (l) { label = l[1]; first = null; rec = null; continue; }
            const o = OP.exec(line);
            if (!o) continue;
            const at = +o[3];
            if (first === null) { first = at; if (/^(loc|code)_/.test(label ?? '')) labels.push(rec = { label, first, last: at, file: p.replace(/\\/g, '/') }); }
            if (rec) rec.last = at;
            if (/^(JSR|JSL|JMP|JML|BRL|BRA|B[A-Z]{2}|PER)$/.test(o[1])) for (const m of line.matchAll(FLOWREF)) edges.push({ src: at, dst: parseInt(m[1], 16) });
            const bad = (o[1] === 'COP' && /#/.test(o[2])) || ['WDM', 'STP', 'BRK'].includes(o[1]);
            if (bad && !(f[at] & 1) && label && !(f[first] & 1) && !codeTyped.has(first) && !found.has(first)) found.set(first, [label, p.replace(/\\/g, '/'), `${o[1]}${o[2].trim() ? ' ' + o[2].trim() : ''} at ${hex(at)}`]);
        }
    }
    if (!found.size && unreachedPass) {
        const byStart = labels.filter((r) => !(f[r.first] & 1)).sort((a, b) => a.first - b.first);
        const owner = (off) => { let lo = 0, hi = byStart.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (byStart[m].first > off) hi = m - 1; else if (byStart[m].last + 4 <= off) lo = m + 1; else return byStart[m]; } return null; };
        const reached = new Set(), queue = [], srcOwner = new Map();
        for (const e of edges) {
            const t = owner(e.dst);
            if (!t) continue;
            if (f[e.src] & 1) { if (!reached.has(t)) { reached.add(t); queue.push(t); } }
            else { const so = owner(e.src); if (so) { if (!srcOwner.has(so)) srcOwner.set(so, []); srcOwner.get(so).push(t); } }
        }
        while (queue.length) for (const t of srcOwner.get(queue.shift()) ?? []) if (!reached.has(t)) { reached.add(t); queue.push(t); }
        const types = JSON.parse(readFileSync('eu/types.json', 'utf8'));
        for (const r of byStart) if (!reached.has(r) && !found.has(r.first) && types[r.first] !== 'Code') found.set(r.first, [r.label, r.file, 'not reached from executed code']);
        unreachedPass = false;
    }
    if (found.size) {
        setTypes([...found.keys()]);
        for (const [a, [label, p, why]] of found) appendFileSync(logPath, `| ${a} | ${hex(a)} | ${p.split('/').pop()} | ${why} in ${label}, never executed |\n`);
        console.log(`pass ${i + 1}: typed ${found.size} labels Binary`);
        continue;
    }
    const out = run('npm test');
    if (/PASS: byte-identical/.test(out)) { console.log(`byte-exact test passes after ${i} passes`); process.exit(0); }
    const rel = /Invalid (?:relative )?operand '(?:\w+\.)?(?:loc|code|binary)_([0-9A-F]{6})'/.exec(out);
    if (rel) { // a branch into bytes typed Binary: the target is code after all
        const at = parseInt(rel[1], 16);
        if (codeTyped.has(at)) { console.log(`branch target ${rel[1]} is typed Code and still has no label (M/X state before it?); fix by hand`); process.exit(1); }
        setTypes([at], 'Code');
        appendFileSync(logPath, `| ${at} | ${rel[1]} | | test: a branch lands here, typed Code |\n`);
        console.log(`pass ${i + 1}: branch target ${rel[1]} typed Code`);
        continue;
    }
    const m = /Error processing (\S+) at line (\d+): (.*)/.exec(out);
    if (!m) { console.log('test failed:\n' + out.split('\n').filter((l) => !/^\s+at /.test(l)).slice(-8).join('\n')); process.exit(1); }
    const file = files().find((p) => p.replace(/\\/g, '/').endsWith(`/${m[1]}.asm`));
    const lines = readFileSync(file, 'utf8').split('\n');
    let k = +m[2] - 1; while (k >= 0 && !LABEL.test(lines[k])) k--;
    const label = k >= 0 ? LABEL.exec(lines[k])[1] : null;
    const first = lines.slice(k + 1).map((l) => OP.exec(l)).find(Boolean);
    if (!label || !first || (f[+first[3]] & 1)) { console.log(`test stops at ${m[1]}:${m[2]} (${m[3]}) inside executed code ${label}; fix by hand`); process.exit(1); }
    setTypes([+first[3]]);
    appendFileSync(logPath, `| ${first[3]} | ${hex(+first[3])} | ${m[1]}.asm | test: ${m[3]} in ${label}, never executed |\n`);
    console.log(`pass ${i + 1}: test stopped in ${label} (${m[3]}), typed Binary`);
}
console.log('stopped after --max passes');
