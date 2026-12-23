// Static scan of the COP command handlers (plan Phase 3.2). The dispatcher $80:8378 (REP #$20, script pointer in
// $36-$38 = return address - 1, id = [$36], INC $36, JMP ($83B2,X)) leaves $36 at the first operand. Handlers read
// operands with LDA [$36] / INC $36 (or LDY #n, LDA [$36],Y) and leave by
//   LDA $36 (+k) / STA $02,S / RTI     -> resume after the operands
//   JMP $8390 / $8397 / $83A0 / $83A9  -> resume $36 + 2 / 4 / 5 / 8
//   LDA [$36] / STA $02,S / RTI        -> continue at the operand pointer (goto)
//   PLA / PLA / RTL                    -> yield the actor until the next frame (resumes at the word in $000A,X)
// Each handler is followed along every branch (JSR into bank $80 inlined, JSL skipped), with M/X tracked and A
// tracked as "$36 + k" or "operand pointer". Output per id: handler, exits with operand byte counts, highest
// [$36],Y offset read, and anything unexplained. Read-only.
// Usage: node --env-file=.env.local scripts/analysis/cop-scan.mjs [--json]
import { readFileSync } from 'fs';

const rom = readFileSync(process.env.ROM_PATH);
const TABLE = 0x83b2, COUNT = 240, BANK = 0x80;
const off = (pc) => ((pc >> 16) & 0x3f) << 16 | (pc & 0xffff);
const LEN = { imp: 0, i8: 1, d: 1, a: 2, al: 3, r: 1, rl: 2, mv: 2 };
// opcode → [mnemonic, operand kind]; 'm'/'x' = immediate sized by M/X
const ops = `BRK i8|ORA d|COP i8|ORA d|TSB d|ORA d|ASL d|ORA d|PHP imp|ORA m|ASL imp|PHD imp|TSB a|ORA a|ASL a|ORA al
BPL r|ORA d|ORA d|ORA d|TRB d|ORA d|ASL d|ORA d|CLC imp|ORA a|INC imp|TCS imp|TRB a|ORA a|ASL a|ORA al
JSR a|AND d|JSL al|AND d|BIT d|AND d|ROL d|AND d|PLP imp|AND m|ROL imp|PLD imp|BIT a|AND a|ROL a|AND al
BMI r|AND d|AND d|AND d|BIT d|AND d|ROL d|AND d|SEC imp|AND a|DEC imp|TSC imp|BIT a|AND a|ROL a|AND al
RTI imp|EOR d|WDM i8|EOR d|MVP mv|EOR d|LSR d|EOR d|PHA imp|EOR m|LSR imp|PHK imp|JMP a|EOR a|LSR a|EOR al
BVC r|EOR d|EOR d|EOR d|MVN mv|EOR d|LSR d|EOR d|CLI imp|EOR a|PHY imp|TCD imp|JML al|EOR a|LSR a|EOR al
RTS imp|ADC d|PER rl|ADC d|STZ d|ADC d|ROR d|ADC d|PLA imp|ADC m|ROR imp|RTL imp|JMP a|ADC a|ROR a|ADC al
BVS r|ADC d|ADC d|ADC d|STZ d|ADC d|ROR d|ADC d|SEI imp|ADC a|PLY imp|TDC imp|JMP a|ADC a|ROR a|ADC al
BRA r|STA d|BRL rl|STA d|STY d|STA d|STX d|STA d|DEY imp|BIT m|TXA imp|PHB imp|STY a|STA a|STX a|STA al
BCC r|STA d|STA d|STA d|STY d|STA d|STX d|STA d|TYA imp|STA a|TXS imp|TXY imp|STZ a|STA a|STZ a|STA al
LDY x|LDA d|LDX x|LDA d|LDY d|LDA d|LDX d|LDA d|TAY imp|LDA m|TAX imp|PLB imp|LDY a|LDA a|LDX a|LDA al
BCS r|LDA d|LDA d|LDA d|LDY d|LDA d|LDX d|LDA d|CLV imp|LDA a|TSX imp|TYX imp|LDY a|LDA a|LDX a|LDA al
CPY x|CMP d|REP i8|CMP d|CPY d|CMP d|DEC d|CMP d|INY imp|CMP m|DEX imp|WAI imp|CPY a|CMP a|DEC a|CMP al
BNE r|CMP d|CMP d|CMP d|PEI d|CMP d|DEC d|CMP d|CLD imp|CMP a|PHX imp|STP imp|JML a|CMP a|DEC a|CMP al
CPX x|SBC d|SEP i8|SBC d|CPX d|SBC d|INC d|SBC d|INX imp|SBC m|NOP imp|XBA imp|CPX a|SBC a|INC a|SBC al
BEQ r|SBC d|SBC d|SBC d|PEA a|SBC d|INC d|SBC d|SED imp|SBC a|PLX imp|XCE imp|JSR a|SBC a|INC a|SBC al`.split(/[|\n]/).map((s) => s.split(' '));
const HELPERS = { 0x8390: 2, 0x8397: 4, 0x83a0: 5, 0x83a9: 8 };

function scan(entry) {
    const exits = new Set(), notes = new Set(), reads = new Map(), gotos = new Set(), codes = new Set(), banks = new Set();
    let maxY = 0, steps = 0;
    const seen = new Set();
    const stack = [{ pc: entry, m: false, x: false, inc: 0, acc: null, y: null, calls: [], pla: 0 }];
    while (stack.length) {
        let s = stack.pop();
        for (;;) {
            if (++steps > 200000) { notes.add('variable length (loop over operands)'); return { exits: [...exits], notes: [...notes], maxY, reads: [...reads], gotos: [...gotos], variable: true }; }
            const key = `${s.pc}|${s.m}|${s.x}|${s.inc}|${s.acc}|${s.calls.join(',')}|${s.pla}`;
            if (seen.has(key)) break;
            seen.add(key);
            const o = off((BANK << 16) | s.pc), b = rom[o], [op, kind] = ops[b];
            const n = kind === 'm' ? (s.m ? 1 : 2) : kind === 'x' ? (s.x ? 1 : 2) : LEN[kind];
            let v = 0; for (let i = 0; i < n; i++) v |= rom[o + 1 + i] << (8 * i);
            const next = (s.pc + 1 + n) & 0xffff;
            const t = { ...s, pc: next, calls: s.calls };
            if (['BRK', 'COP', 'WDM', 'STP'].includes(op)) { notes.add(`${op} at $80:${s.pc.toString(16)}`); break; }
            if (op === 'REP') { if (v & 0x20) t.m = false; if (v & 0x10) t.x = false; }
            else if (op === 'SEP') { if (v & 0x20) t.m = true; if (v & 0x10) t.x = true; }
            else if (b === 0xe6 && v === 0x36) t.inc = s.inc + 1;               // INC $36
            else if (b === 0xa5 && v === 0x36) t.acc = s.inc;                   // LDA $36
            else if (b === 0xa7 && v === 0x36) { t.acc = 'ptr'; t.ptrAt = s.inc; t.from = s.inc; reads.set(s.inc, Math.max(reads.get(s.inc) ?? 0, s.m ? 1 : 2)); } // LDA [$36]
            else if (b === 0xb7 && v === 0x36) { if (s.y != null) { maxY = Math.max(maxY, s.y + 2); reads.set(s.inc + s.y, Math.max(reads.get(s.inc + s.y) ?? 0, s.m ? 1 : 2)); } t.acc = s.y === 0 ? 'ptr' : null; t.ptrAt = s.y == null ? null : s.inc + s.y; }
            else if (b === 0x9d && v === 0x000a && s.acc === 'ptr') codes.add(s.from);   // STA $000A,X: resume address of the actor
            else if (b === 0x9d && v === 0x000c && s.acc === 'ptr') banks.add(s.from);   // STA $000C,X: its bank
            else if (b === 0x83 && v === 4 && s.acc === 'ptr') banks.add(s.from);        // STA $04,S: bank of a long goto
            else if (b === 0x9f && v === 0x7f0004 && s.acc === 'ptr') codes.add(s.from); // STA $7F0004,X: return address for Cop01
            else if (b === 0xa0) t.y = v;                                       // LDY #
            else if (op === 'INY') t.y = s.y == null ? null : s.y + 1;
            else if (op === 'INC' && kind === 'imp') t.acc = typeof s.acc === 'number' ? s.acc + 1 : null;
            else if (op === 'DEC' && kind === 'imp') t.acc = typeof s.acc === 'number' ? s.acc - 1 : null;
            else if (b === 0x69) t.acc = typeof s.acc === 'number' ? s.acc + v : null;   // ADC # (after CLC)
            else if (op === 'CLC') { /* keep */ }
            else if (b === 0x83 && v === 2) {                                   // STA $02,S
                t.ret = s.acc; if (s.acc === 'ptr') gotos.add(s.ptrAt);
            }
            else if (op === 'PLA') t.pla = s.pla + 1;
            else if (op === 'RTI') {
                const r = s.ret;
                exits.add(r === 'ptr' ? `goto@${s.ptrAt}` : typeof r === 'number' ? `+${r}` : r === undefined ? 'rti(no STA $02,S)' : 'rti(?)');
                break;
            }
            else if (op === 'RTL') { exits.add(s.pla >= 2 ? 'yield' : 'rtl'); break; }
            else if (op === 'JSR' && kind === 'a' && v < 0x8000) { t.acc = null; notes.add('JSR to RAM $' + v.toString(16)); }
            else if (op === 'JSR' && kind === 'a') {
                if (s.calls.length > 6) { notes.add('deep JSR'); }
                else { stack.push({ ...t, pc: v, calls: [...s.calls, next], acc: null }); break; }
            }
            else if (op === 'JSR') { notes.add(`JSR (,X) at $80:${s.pc.toString(16)}`); t.acc = null; }
            else if (op === 'RTS') {
                if (!s.calls.length) { exits.add('rts'); break; }
                stack.push({ ...s, pc: s.calls.at(-1), calls: s.calls.slice(0, -1), acc: null }); break;
            }
            else if (op === 'JSL') t.acc = null;
            else if (op === 'JMP' && b === 0x4c) {
                if (HELPERS[v] != null) { exits.add(`+${s.inc + HELPERS[v]}`); break; }
                stack.push({ ...t, pc: v }); break;
            }
            else if (op === 'JMP' || op === 'JML') { exits.add(`${op} $${v.toString(16)}`); break; }
            else if (op === 'BRA' || op === 'BRL') {
                const d = op === 'BRA' ? (v << 24 >> 24) : (v << 16 >> 16);
                stack.push({ ...t, pc: (next + d) & 0xffff }); break;
            }
            else if (kind === 'r') { stack.push({ ...t, pc: (next + (v << 24 >> 24)) & 0xffff }); }
            else if (b === 0x29 && v === 0xff) { /* byte of the same operand */ }
            else if (/^(LDA|PLA|TXA|TYA|TDC|TSC|AND|ORA|EOR|ASL|LSR|ROL|ROR|SBC|XBA)$/.test(op)) t.acc = null;
            if (op === 'LDY' && b !== 0xa0) t.y = null;
            if (op === 'TAY' || op === 'PLY' || op === 'TXY') t.y = null;
            s = t;
        }
    }
    return { exits: [...exits].sort(), notes: [...notes], maxY, reads: [...reads].sort((a, b) => a[0] - b[0]), gotos: [...gotos], codes: [...codes], banks: [...banks] };
}

const out = [];
for (let id = 0; id < COUNT; id++) {
    const h = rom.readUInt16LE(off(0x800000 | TABLE) + 2 * id);
    if (h === 0xffff) { out.push({ id, handler: null }); continue; }
    out.push({ id, handler: `$80:${h.toString(16).toUpperCase()}`, ...scan(h) });
}
if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 1));
else for (const r of out) console.log(`${r.id.toString(16).toUpperCase().padStart(2, '0')} ${r.handler ?? '-'} ${r.exits?.join(' ') ?? ''}${r.maxY ? ` [$36],Y up to ${r.maxY}` : ''}${r.notes?.length ? ' ! ' + r.notes.join('; ') : ''} reads ${r.reads?.slice(0, 12).map(([o, w]) => o + ':' + w).join(',') ?? ''}`);
