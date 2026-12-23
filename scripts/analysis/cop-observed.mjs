// Operand sizes of COP commands as the code/data log saw them (plan Phase 3.2). A COP that ran leaves its opcode and
// id byte marked code, the operands it read with LDA [$36] marked data only, and code again where the script went on.
// Per id: how often each operand length was seen (k = data-only bytes between the id byte and the next code byte;
// "goto" when no code follows within 32 bytes). Compare with scripts/analysis/cop-scan.mjs. Read-only.
// Usage: node --env-file=.env.local scripts/analysis/cop-observed.mjs [artifacts/cdl/warp-all.cdl] [--json]
import { readFileSync } from 'fs';

const rom = readFileSync(process.env.ROM_PATH);
const raw = readFileSync(process.argv.find((a) => a.endsWith('.cdl')) ?? 'artifacts/cdl/warp-all.cdl');
const f = raw.subarray(9);
const seen = {};
for (let i = 0; i + 2 < f.length; i++) {
    if (rom[i] !== 0x02 || !(f[i] & 1) || !(f[i + 1] & 1)) continue;
    let k = 0;
    while (k < 32 && !(f[i + 2 + k] & 1) && (f[i + 2 + k] & 2)) k++;
    const resumed = k < 32 && (f[i + 2 + k] & 1);
    const id = rom[i + 1];
    const key = resumed ? String(k) : `goto(${k}+)`;
    ((seen[id] ??= {})[key] ??= []).push(i);
}
if (process.argv.includes('--json')) console.log(JSON.stringify(seen));
else for (const id of Object.keys(seen).map(Number).sort((a, b) => a - b))
    console.log(id.toString(16).toUpperCase().padStart(2, '0'), Object.entries(seen[id]).map(([k, v]) => `${k}×${v.length}`).join(' '));
