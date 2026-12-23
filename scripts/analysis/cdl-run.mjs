// Code/data log (Mesen2 CDL) of the EU ROM, for the code census (plan Phase 3.3, guide 03 §Code/data log).
// Runs headless (--testrunner) with the input script of warp-sweep.mjs: power-on, intro, file screen, new game until
// Ark has control in Crysta (frame 12000), and saves that log as boot-newgame. Then, unless --boot-only, warps through
// every scene id with a map metadata entry from a save state at the NMI entry ($85:FA27), runs `frames` frames each,
// and saves the merged log as warp-all. The log is cumulative (boot + warps); load states do not clear it.
// A warp whose scene id does not settle is listed in the json, as its log may carry code run from data.
// Analysis only: writes artifacts/cdl/<name>.cdl (Mesen CDLv2: "CDLv2", CRC32 placeholder, one flag byte per ROM byte;
// 0x01 code, 0x02 data, 0x04 jump target, 0x08 sub entry, 0x10 X 8-bit, 0x20 M 8-bit) and <name>.json.
// Usage: node --env-file-if-exists=.env.local scripts/analysis/cdl-run.mjs [--boot-only] [--frames=160]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, rmSync, copyFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const mesen = process.env.MESEN_EXE ?? 'C:/Work/GaiaMesen/McpHost/bin/Release/net10.0/Mesen.exe';
const rom = resolve(process.env.ROM_PATH || 'rebuilt/GaiaLabs-Terranigma.smc');
const bootOnly = process.argv.includes('--boot-only');
const step = Number(process.argv.find((a) => a.startsWith('--frames='))?.slice(9) ?? 160);
const bytes = readFileSync(rom);
const ids = [];
if (!bootOnly) for (let id = 0; id < 0x450; id++) {
    const o = 0x6959c + 3 * id;
    if ((bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16)) !== 2) ids.push(id);
}
const START = 12000;
const lua = `local frame = 0
local function rd16(a) return emu.read(a, emu.memType.snesWorkRam) | (emu.read(a + 1, emu.memType.snesWorkRam) << 8) end
local function wr16(a, v) emu.write(a, v & 0xFF, emu.memType.snesWorkRam); emu.write(a + 1, (v >> 8) & 0xFF, emu.memType.snesWorkRam) end
local function dump(name)
  local d = emu.getCdlData(emu.memType.snesPrgRom)
  local n = #d + 1
  for s = 0, n - 1, 32768 do
    local t = {}
    for i = s, math.min(s + 32767, n - 1) do t[#t + 1] = string.format("%02x", d[i]) end
    print("CDL " .. name .. " " .. s .. " " .. table.concat(t))
  end
end
local IDS = { ${ids.join(', ')} }
local seq = { [2500] = { down = true }, [2520] = { down = true }, [2540] = { down = true }, [2600] = { a = true } }
emu.addEventCallback(function()
  local f = frame
  if f > 600 and f < 2400 and f % 100 < 6 then emu.setInput({ start = true }, 0) return end
  for k, v in pairs(seq) do if f >= k and f < k + 6 then emu.setInput(v, 0) return end end
  if f > 2700 and f < 11000 and f % 60 < 6 then
    if (f // 60) % 2 == 0 then emu.setInput({ start = true }, 0) else emu.setInput({ a = true }, 0) end
  end
end, emu.eventType.inputPolled)
local state, slot, phase, pending = nil, 1, 0, false
emu.addMemoryCallback(function()
  if frame < ${START} then return end
  if state == nil then
    dump("boot-newgame")
    if #IDS == 0 then emu.stop(0) return end
    state = emu.createSavestate(); pending = true
  end
  if pending and slot <= #IDS then emu.loadSavestate(state); wr16(0x047C, IDS[slot]); pending = false; phase = 0 end
end, emu.callbackType.exec, 0x85FA27, 0x85FA27)
emu.addEventCallback(function()
  frame = frame + 1
  if state == nil or pending then return end
  phase = phase + 1
  if phase == ${step} then
    print(string.format("WARP %03X %03X", IDS[slot], rd16(0x047E)))
    slot, pending = slot + 1, true
    if slot > #IDS then dump("warp-all"); emu.stop(0) end
  end
end, emu.eventType.endFrame)
`;
const outDir = resolve('artifacts/cdl');
mkdirSync(outDir, { recursive: true });
const luaFile = join(tmpdir(), `tn-cdl-${process.pid}.lua`);
// Mesen loads <Debugger folder>/<rom name>.cdl when the debugger starts and keeps adding to it, so a log of the ROM
// under its own name holds every earlier session. Run a copy with a fresh name, and remove the .cdl Mesen saves for it.
const romCopy = join(tmpdir(), `tn-cdl-${process.pid}.sfc`);
copyFileSync(rom, romCopy);
const mesenCdl = [join(homedir(), 'OneDrive/Documents/Mesen2/Debugger'), join(homedir(), 'Documents/Mesen2/Debugger')].map((d) => join(d, `tn-cdl-${process.pid}.cdl`));
writeFileSync(luaFile, lua);
let out = '';
try {
    out = execFileSync(mesen, ['--testrunner', '--timeout=7200', romCopy, luaFile], { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });
} catch (e) {
    out = String(e.stdout ?? '');
} finally {
    rmSync(luaFile, { force: true });
    rmSync(romCopy, { force: true });
    for (const f of mesenCdl) rmSync(f, { force: true });
}
const logs = {};
for (const m of out.matchAll(/^CDL (\S+) (\d+) ([0-9a-f]+)/gm)) {
    (logs[m[1]] ??= []).push([+m[2], Buffer.from(m[3], 'hex')]);
}
const warps = [...out.matchAll(/^WARP ([0-9A-F]+) ([0-9A-F]+)/gm)].map((m) => ({ id: m[1], now: m[2] }));
for (const [name, chunks] of Object.entries(logs)) {
    const size = Math.max(...chunks.map(([s, b]) => s + b.length));
    const flags = Buffer.alloc(size);
    for (const [s, b] of chunks) b.copy(flags, s);
    writeFileSync(join(outDir, `${name}.cdl`), Buffer.concat([Buffer.from('CDLv2'), Buffer.alloc(4), flags]));
    let code = 0, data = 0;
    for (const f of flags) { if (f & 1) code++; if (f & 2) data++; }
    const info = { rom, made: 'scripts/analysis/cdl-run.mjs', frames: step, code, data, warps: name === 'warp-all' ? warps : undefined };
    writeFileSync(join(outDir, `${name}.json`), JSON.stringify(info, null, 1));
    console.log(`${name}: ${size} bytes, code ${code}, data ${data}`);
}
const errors = out.split(/\r?\n/).filter((l) => l && !/^(CDL|WARP) /.test(l)).slice(0, 20);
if (errors.length) console.log(errors.join('\n'));
