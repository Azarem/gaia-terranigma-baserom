// Scene id probe: runs a ROM headless in Mesen2 (--testrunner) from power-on into a new game and logs every
// write to the scene id words $7E:047E/$7E:0480 (WRAM, any mirror), with screenshots.
// Analysis only: writes to artifacts/probe/, never to eu/, jp/, notes/ or extracted/.
// Usage: node scripts/analysis/scene-watch.mjs [rom] [frames]
//   rom     defaults to the EU ROM of .env.local (ROM_PATH)
//   frames  defaults to 9000 (the new game reaches Ark's room in Crysta at about frame 6400, EU/PAL)
//   MESEN_EXE overrides the Mesen2 path (default C:/Work/GaiaMesen/McpHost/bin/Release/net10.0/Mesen.exe).
// Input script (EU): Start pulses through the intro, three Downs to "New Game" on the file screen, then A and
// Start pulses through the opening. Run with node --env-file-if-exists=.env.local.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const mesen = process.env.MESEN_EXE ?? 'C:/Work/GaiaMesen/McpHost/bin/Release/net10.0/Mesen.exe';
const rom = resolve(process.argv[2] ?? process.env.ROM_PATH ?? 'rebuilt/GaiaLabs-Terranigma.smc');
const maxFrame = Number(process.argv[3] ?? 9000);
const outDir = resolve('artifacts/probe');
mkdirSync(outDir, { recursive: true });

const lua = `local frame = 0
local function rd16(a) return emu.read(a, emu.memType.snesWorkRam) | (emu.read(a + 1, emu.memType.snesWorkRam) << 8) end
emu.addMemoryCallback(function(addr, value)
  print(string.format("W f=%d addr=%06X val=%02X", frame, addr, value))
end, emu.callbackType.write, 0x047E, 0x0481, emu.cpuType.snes, emu.memType.snesWorkRam)
local seq = { [2500] = { down = true }, [2520] = { down = true }, [2540] = { down = true }, [2600] = { a = true } }
emu.addEventCallback(function()
  local f = frame
  if f > 600 and f < 2400 and f % 100 < 6 then emu.setInput({ start = true }, 0) return end
  for k, v in pairs(seq) do if f >= k and f < k + 6 then emu.setInput(v, 0) return end end
  if f > 2700 and f % 60 < 6 then
    if (f // 60) % 2 == 0 then emu.setInput({ start = true }, 0) else emu.setInput({ a = true }, 0) end
  end
end, emu.eventType.inputPolled)
local last = -1
emu.addEventCallback(function()
  frame = frame + 1
  local id = rd16(0x047E)
  if id ~= last and frame > 1 then last = id; SHOT = frame + 120 end
  if SHOT == frame or frame == ${maxFrame} then
    local png = emu.takeScreenshot(); local t = {}
    for i = 1, #png do t[#t + 1] = string.format("%02x", string.byte(png, i)) end
    print(string.format("PNG %d %03X %s", frame, id, table.concat(t)))
  end
  if frame >= ${maxFrame} then emu.stop(0) end
end, emu.eventType.endFrame)
`;
const luaFile = join(tmpdir(), `tn-scene-${process.pid}.lua`);
writeFileSync(luaFile, lua);
let out = '';
try {
    out = execFileSync(mesen, ['--testrunner', rom, luaFile], { encoding: 'utf8', maxBuffer: 256 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
} catch (e) {
    out = String(e.stdout ?? '');
} finally {
    rmSync(luaFile, { force: true });
}
const stem = basename(rom).replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '_');
for (const m of out.matchAll(/^PNG (\d+) ([0-9A-F]+) ([0-9a-f]+)/gm)) {
    writeFileSync(join(outDir, `${stem}_f${m[1]}_scene${m[2]}.png`), Buffer.from(m[3], 'hex'));
}
const log = out.split(/\r?\n/).filter((l) => l.startsWith('W '));
writeFileSync(join(outDir, `${stem}_scene-writes.log`), log.join('\n') + '\n');
for (const l of log) console.log(l);
console.log(`${log.length} writes; screenshots and log in ${outDir}`);
