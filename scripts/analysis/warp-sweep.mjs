// Warp sweep: one screenshot per scene id. Runs the ROM headless in Mesen2 (--testrunner) into a new game until
// Ark has control in Crysta, saves a state, then for each scene id loads that state, writes the id to the
// "next scene" word $7E:047C (read by the scene changer at $8D:86F8, which copies it to $047E) and takes a
// screenshot after the given number of frames. "reached" in the json is false when $047E did not become the id.
// Analysis only: writes to artifacts/warp/, never to eu/, jp/, notes/ or extracted/.
// Usage: node --env-file-if-exists=.env.local scripts/analysis/warp-sweep.mjs [rom] [first-id] [last-id] [frames]
//   rom       defaults to ROM_PATH (EU; pass "" to keep the default); ids are hex, default every id with a map metadata entry (table 0x6959C)
//   frames    frames after the warp before the screenshot, default 200
//   MESEN_EXE overrides the Mesen2 path (default C:/Work/GaiaMesen/McpHost/bin/Release/net10.0/Mesen.exe).
// Output: artifacts/warp/scene_XXX.png and artifacts/warp/sweep.json ({ id, reached, frame } per id).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const mesen = process.env.MESEN_EXE ?? 'C:/Work/GaiaMesen/McpHost/bin/Release/net10.0/Mesen.exe';
const rom = resolve(process.argv[2] || process.env.ROM_PATH || 'rebuilt/GaiaLabs-Terranigma.smc');
const first = parseInt(process.argv[3] ?? '0', 16), last = parseInt(process.argv[4] ?? '44F', 16);
const step = Number(process.argv[5] ?? 200);

// Scene ids with a metadata entry: 3-byte pointers at 0x6959C, $00:0002 = none (OQ-001). EU table; the JP
// table may sit elsewhere.
const bytes = readFileSync(rom);
const ids = [];
for (let id = first; id <= last; id++) {
    const o = 0x6959c + 3 * id;
    if ((bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16)) !== 2) ids.push(id);
}

const START = 12000; // Ark has control in Crysta from about frame 11500 with this input script (EU/PAL)
const lua = `local frame = 0
local function rd16(a) return emu.read(a, emu.memType.snesWorkRam) | (emu.read(a + 1, emu.memType.snesWorkRam) << 8) end
local function wr16(a, v) emu.write(a, v & 0xFF, emu.memType.snesWorkRam); emu.write(a + 1, (v >> 8) & 0xFF, emu.memType.snesWorkRam) end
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
-- Save states can only be made or loaded inside an exec callback: use the NMI handler's entry ($85:FA27, EU), which
-- runs every frame whatever the scene does, so every warp starts from the same state at the same instruction.
local state, slot, phase, pending = nil, 1, 0, false
emu.addMemoryCallback(function()
  if frame < ${START} then return end
  if state == nil then state = emu.createSavestate(); pending = true end
  if pending and slot <= #IDS then emu.loadSavestate(state); wr16(0x047C, IDS[slot]); pending = false; phase = 0 end
end, emu.callbackType.exec, 0x85FA27, 0x85FA27)
emu.addEventCallback(function()
  frame = frame + 1
  if state == nil or pending then return end
  if slot > #IDS then emu.stop(0) return end
  phase = phase + 1
  if phase == ${step} then
    local png = emu.takeScreenshot(); local t = {}
    for j = 1, #png do t[#t + 1] = string.format("%02x", string.byte(png, j)) end
    print(string.format("PNG %03X %03X %s", IDS[slot], rd16(0x047E), table.concat(t)))
    slot, pending = slot + 1, true
    if slot > #IDS then emu.stop(0) end
  end
end, emu.eventType.endFrame)
`;
const outDir = resolve('artifacts/warp');
mkdirSync(outDir, { recursive: true });
const luaFile = join(tmpdir(), `tn-warp-${process.pid}.lua`);
writeFileSync(luaFile, lua);
let out = '';
try {
    out = execFileSync(mesen, ['--testrunner', '--timeout=7200', rom, luaFile], { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });
} catch (e) {
    out = String(e.stdout ?? '');
} finally {
    rmSync(luaFile, { force: true });
}
const result = [];
for (const m of out.matchAll(/^PNG ([0-9A-F]+) ([0-9A-F]+) ([0-9a-f]+)/gm)) {
    writeFileSync(join(outDir, `scene_${m[1]}.png`), Buffer.from(m[3], 'hex'));
    result.push({ id: m[1], reached: m[1] === m[2], now: m[2] });
}
const errors = out.split(/\r?\n/).filter((l) => l && !l.startsWith('PNG ')).slice(0, 20);
writeFileSync(join(outDir, `sweep_${first.toString(16)}-${last.toString(16)}.json`), JSON.stringify({ rom, step, ids: ids.length, shots: result.length, result, errors }, null, 1));
console.log(`${ids.length} ids, ${result.length} screenshots, ${result.filter((r) => !r.reached).length} not reached; ${outDir}`);
if (errors.length) console.log(errors.join('\n'));
