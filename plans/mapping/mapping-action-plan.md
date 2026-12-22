# Terranigma (EU) — mapping plan

Status (2026-12-22): **draft, waiting for User's review.** Phase 0 (setup) and Phase 1 (all-`Binary` baseline) are done. The "first round" proposed for approval is Phases 2–5 (§4). Follows the gaia-core ROM mapping guide (`gaia-core/docs/rom-mapping/`, "the guide"): its rules (README), setup (01), work order and gates (04) and pitfalls (15). Phase numbers are the guide's (04 §Order of work). Written from the ROMs, `docs/datacrystal/` (Data Crystal ROM map, RAM map, text tables), the gaia-core guide (`gaia-core/docs/rom-mapping/`) and the sibling baseroms (`gaia-brainlord-baserom` for tools and plan format, `gaia-iog-baserom` and `gaia-blazer-baserom` as the closest engines, `gaia-rs1-baserom` for the newest tooling).

Goal: every byte of the EU ROM is covered by a `files.json` asset, a typed `blocks.json` part, or the header; every compressed asset extracts decompressed and rebuilds; every scene's asset and actor lists are typed and named; code is split into named, documented modules; WRAM is named. The JP ROM is ported from the EU mapping at the end.

Each phase ends with a gate and a suggested commit message. Progress goes in §6 (never delete rows); open questions as `OQ-…` files under `plans/extracted-audit/questions/`.

---

## 0. Conventions (read first)

| Topic | Rule |
|---|---|
| ROM layout | HiROM FastROM (map mode `$31`), **4 MiB = 64 banks** (`$C0`–`$FF`). Every JSON key and every `start`/`end` is a decimal file offset. File offset = SNES address − `$C00000` for `$C0`–`$FF`; the `$80`–`$BF` / `$00`–`$3F` mirrors map only `$8000`–`$FFFF`, offset = `(bank & $3F) × $10000 + addr`. The game runs code through the `$80`–`$85` mirrors (FastROM). Label suffixes are file offsets in hex. |
| Banks | `floor(offset / 65536)` = HiROM bank (`eu/names/bankNN.json`, `notes/*/bankNN.json`, NN = `00`–`3F`). |
| Layout | `eu/` (primary), `jp/` (second region, Phase 11). Names in `eu/names/bankNN.json` merged by `src/names.ts`; notes in `notes/{blockNotes,partNotes,comments}/bankNN.json`. |
| Tools | Notes/names/blocks change only through `npm run merge`, `npm run names`, `npm run blocks` (`.cursor/rules/no-adhoc-scripts.mdc`). Analysis scripts are Node only, in `scripts/analysis/`, read-only. Generators that write specs or seed files live in `scripts/import/`. |
| Facts | Never invent names (places, people, items). Source: the ROM's own text, the manual, a cited guide; otherwise neutral ids plus an `OQ-` row. |
| Git | The agent never commits or pushes. Each phase ends with a suggested commit message; User commits. No GitHub repository until User asks. |
| Gate | `npm run extract:lt` → `npm run rebuild` → `npm run names -- --check` → `npm run merge -- --check` (once code carries address tags). SHA-stable while the layout is pinned: every mapping change keeps SHA-1 `911239b4…` unless the plan records why. Never compare the original ROM with a rebuild byte- or location-wise (`.cursor/rules/no-rom-comparison.mdc`); the baseline SHA-1 equal to the original is a recorded fact, not a check method. |

---

## 1. Baseline findings

### 1.1 The ROMs

| Field | EU (`Terranigma (Europe).sfc`) | JP (`Tenchi Souzou (Japan).sfc`) |
|---|---|---|
| Title | `TERRANIGMA P` | `TENCHI-JPN` |
| Map mode / chipset | `$31` HiROM FastROM / `$02` ROM+RAM+battery | same |
| ROM size code / file size | `$0C` / 4,194,304 | same |
| SRAM | `$03` (8 KB) | same |
| Country | `$02` (Europe, PAL) | `$00` |
| Licensee / extended header | `$33` → maker `01`, game `AQTP` | `$33` → maker `B4`, game `AQTJ` |
| SHA-1 | `911239b4b21106ae4a284454d345c55554985525` | `f787672e766a43a73d9bd310fcb3c2cac024b227` |

Only 6.2 % of bytes are equal at the same offset in EU and JP, so the JP port must match by content (Brain Lord's crosswalk method), not by offset.

### 1.2 Entry points and the Quintet engine

The vectors point at a stub table at `$C0:8000`, exactly as in Illusion of Gaia:

| Vector | Stub | Target (EU) | Target (JP) |
|---|---|---|---|
| RESET (emu) | `$8000` `SEI / CLC / XCE / JML` | `$80:8017` | `$80:8017` |
| NMI | `$8007` `JML` | `$85:FA27` | `$85:F98F` |
| IRQ | `$800B` `JML` | `$85:FB98` (`RTI`) | `$85:FB00` |
| COP | `$800F` `JML` | `$80:8378` | `$80:8378` |
| BRK | `$8013` `JML` | `$85:FB99` | `$85:FB01` |

- Reset sets D = 0, S = `$01FF`, **data bank `$81`** (same default as IoG and gaia-core).
- **COP is a script dispatch, as in the other Quintet games.** `$80:8378` reads the byte after the `COP` from the caller's return address and jumps through `JMP ($83B2,X)`. The table at `$C0:83B2` runs up to the first handler at `$C0:8592`: **240 COP commands** (`$00`–`$EF`). IoG has 209 entries in `db-us/copdef.json`; many Terranigma commands probably match IoG's, but every operand size must be read from its handler (Blazer 2.18 method), not copied.
- Unused emulation vectors hold leftover bytes (EU `$4000 $0004 $A000 $4008 $5000 $0020`); `config.json` writes them as integers.

### 1.3 Existing research (`docs/datacrystal/`)

- `rom_map.txt` (1,716 lines) uses **EU offsets**: the item name table at `0x1285A4` reads `Fire Ring`, `Pyro Ring`, `Ice Ring`… with the EU table of `text_table.txt` (`$20` = space, `$21` = `A`, items preceded by a `$C9` command, terminated by `$D4`). It lists ~1,270 compressed ranges, map metadata (`0x6959C`, `0x100000`, `0x1A8000`, `0x1B0000`), stats tables (`0xDB92A`–`0xDC6FC`: level-up, weapons, armor, rings, enemies), text dictionaries (`$D2`, `$E5`, `$E6` at `0x12C5CD`–`0x12DE0F`), the English font (`0x368000`, 2bpp), and ~40 songs by name.
- `text_table.txt`: JP (hiragana/katakana modes `$D0`/`$D1`, kanji via `$80`–`$82` prefixes), French, English (+German umlauts) tables and dictionaries.
- `ram_map.txt`: a short Data Crystal list plus RetroAchievements notes (location id `$7E047E`, OAM buffer `$7E0A00`, CGRAM buffer `$7F0600`, player x/y `$7E1000`).

All of it is a source to verify, not truth.

### 1.3b Walkthrough sources (`docs/walkthrough/sources/`)

- **KeyBlade999, "Terranigma: An FAQ/Walkthrough"** (GameFAQs, final version 2013-02-26, 10,825 lines, English EU names). Sections are tagged `**TERRA_n**`: walkthrough in 4 chapters (`TERRA_41` The Outset … `TERRA_44` Resurrection of the Hero, with sub-tags per area such as `TERRA_41_PN` Polynese, `TERRA_43_LIO` Liotto), stat items (`TERRA_5`), Magirocks (`TERRA_6`), town expansion (`TERRA_7`), bestiary (`TERRA_8`), bosses (`TERRA_9x`), items, weapons, armor, magic, shops (`TERRA_10`–`TERRA_14`), level-up stats (`TERRA_15`). It also notes JP-only differences (an extra item count at line 397). The sections line up with Data Crystal's tables (stats, weapons, armor, rings, enemies, shops), so they double as checks for Phase 7 typing.
- **Live sources** for what the guide lacks (scene-by-scene room lists, JP names, unused areas): [StrategyWiki](https://strategywiki.org/wiki/Terranigma/Table_of_Contents), [Almar's Guides](https://almarsguides.com/retro/walkthroughs/snes/games/terranigma/) (maps and screenshots per chapter), [RPGClassics subareas](https://shrines.rpgclassics.com/snes/terranigma/subareas.shtml), [Data Crystal](https://datacrystal.tcrf.net/wiki/Terranigma) (lists the PAL language versions and tools: TerraCraft map editor, a data reader, rainwarrior's compressor, worth checking for the compression format in Phase 5). The KeyBlade999 text is copyrighted: the walkthrough pages hold facts with the section tag as citation, never copied prose (guide 05).

### 1.4 Compression hint (not yet proof)

gaia-core's `QuintetLZ` (`dist/`) was run over every "compressed" range of `rom_map.txt` (scratch probe, nothing written to the repo). With the size word read either at +0 or, when the stream starts with `00 00`, at +2, 872 of 1,266 ranges give a buffer of the header's size: 572 of 613 "map arrangement", 53 of 60 sprite graphics, 56 of 66 map graphics, 107 of 143 "map [20]". The test does not yet check the consumed length, so it only says that the format is in the Quintet LZ family with at least one header variant (a leading `00 00` word on graphics). Phase 5 settles it.

### 1.5 Free space

Bank-end filler over 256 bytes (EU): bank `$1B` 1,649 B, bank `$23` 12,704 B. (JP: `$19` and `$21`, same sizes.)

### 1.6 Repository state

Set up 2026-12-22 (Phase 0). Tools from Brain Lord (`src/`, `us/` → `eu/`), `.cursor/rules` adapted, `node_modules/@gaialabs/core` is a junction to `C:\Work\gaia-core` (built `dist/`, last commit `07ea6ce`). Database files start as `{}`; `fileTypes.json` has only `Assembly`, `Patch`, `Unknown`. `git init` done, default branch `main`, nothing committed.

---

## 2. Decisions for User

| # | Question | Default taken (reversible) |
|---|---|---|
| D1 | Region folder name for the English ROM | `eu/` (there is no US release). The guide's default is `us/`; renaming is a search/replace in `src/` |
| D2 | Other European ROMs (German, French, Spanish carts) in scope? | No: EU English + JP only |
| D3 | Track `plans/` and `scripts/` in git? Brain Lord and RS1 ignore both | Tracked (the guide puts the action plan there) |
| D4 | License | None yet (RS1 precedent: decide before publishing) |
| D5 | Walkthrough sources for Phase 2 | Primary: `docs/walkthrough/sources/KeyBlade999.txt` (User's choice, §1.3b). Live sources added where it is thin, each fact cited by URL: StrategyWiki, Almar's Guides, RPGClassics shrine, Data Crystal (live page), and the game's own text, which wins over all of them |
| D6 | Tool set: Brain Lord (strict verifier) or RS1 (`blocks` ops `type`, `to-file`, `join-parts`, `file-tail`, more tolerant verifier) | Brain Lord now; port single RS1 operations when a phase needs them, with the verifier rules of guide 13 |
| D7 | Commit `.mcp.json` (GaiaMesen MCP server, machine paths; guide 03 says ask) | Created; not in `.gitignore`, so it would be committed unless you say no |

---

## Phase 0 — Setup ✅ (2026-12-22)

- [x] 0.1 Folder layout per guide 01 (`eu/`, `jp/`, `notes/`, `baserom/`, `baserom-jp/`, `src/`, `scripts/{analysis,import}/`, `docs/{code,walkthrough}/`, `plans/`).
- [x] 0.2 `src/` from Brain Lord (`index.ts` with EU/JP modules, `names.ts`, `names-jp.ts`, merge/names/blocks/audit tools), paths `us/` → `eu/`, ROM names changed; no Brain Lord name left in `src/`.
- [x] 0.3 `package.json` `@gaialabs/terranigma-baserom` 0.1.0 with the EU and JP script set; `.gitignore` covers `.env.local`, `extracted*/`, `rebuilt*/`, `artifacts/`, ROM and save files.
- [x] 0.4 `config.json` (EU and JP) from `scripts/analysis/read-header.mjs`; vector labels name the stub parts (§1.2), unused vectors as integers.
- [x] 0.5 `git init`. README.
- [x] 0.6 `.mcp.json` for the GaiaMesen MCP server (guide 03), results in `artifacts/mesen/`.
- [x] 0.7 Setup checklist of guide 01: no Brain Lord names or paths in `src/`, database or `package.json`; `.env.local`, `extracted*/`, `rebuilt*/`, `artifacts/` ignored; linked core is `C:\Work\gaia-core` and built; `config.json` matches `read-header.mjs`. Open: `docs/walkthrough/` (Phase 2).

## Phase 1 — All-`Binary` baseline ✅ (2026-12-22)

- [x] 1.1 `scripts/import/baseline-blocks.mjs` writes one block per 32 KB page (128 blocks, 133 parts), header `$C0:FFB0`–`$FFFF` left to core, the five entry stubs as named parts.
- [x] 1.2 Gate: `extract`, `extract:lt`, `rebuild` → 4,194,304 bytes, **SHA-1 `911239b4b21106ae4a284454d345c55554985525`, equal to the original EU ROM** (plain and tagged). Vectors of the rebuilt ROM read back equal to the original. `names --check` OK (0), `audit` no findings. `merge --check` waits for address tags (Phase 3).
- [x] 1.3 JP: `extract-jp`, `rebuild-jp` → **SHA-1 `f787672e766a43a73d9bd310fcb3c2cac024b227`, equal to the original JP ROM.**
- [x] 1.4 Baseline gate of guide 04: **coverage** (`scripts/analysis/coverage.mjs`, from Brain Lord): unmapped 80 bytes = header `$C0:FFB0`–`$FFFF`, 4,181,383 Binary, 12,841 filler; **size** 4,194,304 = original; **vectors** equal to `read-header.mjs` of the original; **SHA-1** the same after a second extract and rebuild, plain and tagged.
- [x] 1.5 Boot test (guide 03): `scripts/analysis/boot-shot.mjs` (from RS1), headless `--testrunner` with the GaiaMesen build `C:/Work/GaiaMesen/McpHost/bin/Release/net10.0/Mesen.exe` (the script's default). EU (PAL) shows the intro text "Growth and decline circle to two wills." over the planet at frame 2000; JP the intro text at 1500 (`artifacts/boot/`). Retested 2026-12-22 after User updated .NET 10. `GaiaMesen/bin/win-x64/Release/Mesen.exe` still exits 150 (its apphost finds only the x86 .NET 10.0.2 runtime); the McpHost copy works.

Suggested commit: `Terranigma phase 0/1: project setup and all-Binary baseline (EU and JP rebuild byte-identical)`.

---

## 4. First round (proposed): Phases 2–5

Order follows guide 04: research before naming, code census before typing data, text early because it is the best source of names.

### Phase 2 — Research and scene list

Guide: 05. Facts with citations, no names before research.


- [ ] 2.1 Sources (D5, §1.3b). Read KeyBlade999 section by section and write facts with citations (section tag or URL) to `docs/walkthrough/*.md`, one page per chapter (`01-the-outset.md` … `04-resurrection-of-the-hero.md`) plus `places.md`, `items.md`, `enemies-and-bosses.md`. Fill gaps from the live sources: places in story order (Underworld, the five continents of the surface world, towns, dungeons), people by place, items/equipment/magic, enemies and bosses, story events, music by place. EU and JP names side by side once the text is readable (Phase 4).
- [ ] 2.2 Verify `docs/datacrystal/rom_map.txt` entries against the EU ROM in a scratch script: which ranges exist, which are pointer tables, which overlap. Output a table in this plan (§1.3) and `OQ-` rows for contradictions.
- [ ] 2.3 Scene id: confirm the "current location" word (`$7E047E` per the RAM map) with Mesen, and find the map metadata table it indexes (`0x6959C` "map metadata pointers"). This gives the scene count and the backbone of `groups.json`.
- [ ] 2.3b Warp sweep screenshots (Phase 3.3 can run early for this): one picture per scene id, matched to the walkthrough places. This is the evidence for scene names.
- [ ] 2.4 First `eu/groups.json`: one group per place, scenes with ids and neutral or game-text names; `docs/walkthrough-crosswalk.md` linking walkthrough steps to scene ids.
- Gate: standard gate, SHA unchanged; scene list complete against the metadata table.

Suggested commit: `Terranigma phase 2: research, scene list and groups`.

### Phase 3 — Boot, main loop, COP engine, code census

Guide: 03 (Mesen MCP, CDL, warp sweep, keep the log clean), 06 (code, M/X, overrides), 16 (Quintet reference: COP state, IoG structs). Pitfall: never type only the vectors as `Code`; add all logged ranges with their M/X at once.


- [ ] 3.1 Boot path from `$80:8017` (WRAM clear, SPC upload, first `JSL`s into banks `$86`/`$8D`), main loop, NMI (`$85:FA27`: DMA to `$4300`…, CGRAM/OAM), IRQ (`RTI`). Name them (`npm run names`), as Brain Lord Phase 1.2–1.3.
- [ ] 3.2 COP engine: the dispatcher `$80:8378`, the 240-entry table `$C0:83B2`, per-command operand sizes read from each handler → `eu/copdef.json`. Compare each handler with IoG's command of the same id; reuse IoG names only where the handler does the same thing. Actor slot layout, data bank `$81` convention → `docs/code/actor-system.md`.
- [ ] 3.3 Mesen2 code/data log (GaiaMesen MCP): boot, title, intro, Crysta, first tower, a battle, menus, save. Then a **warp sweep** through every scene id found in 2.3 (write the location id, trigger a map change, ~160 frames each) to reach map loaders and actor code. Port RS1's `boot-shot.mjs` / `play-probe.mjs` and Brain Lord's `cdl-summary.mjs` / `propose-cdl-blocks.mjs`.
- [ ] 3.4 Code census: bank → role table (§1); `Code` parts for every executed run with CDL M/X flags in `overrides.json`, `Binary` elsewhere; 0 garbage opcodes. Set `bankMirror` once the `.bXX` suffixes show the dominant mirror (expect `80`).
- [ ] 3.5 First names: vectors, boot, main loop, NMI, COP dispatcher, scene loader entry.
- Gate: standard gate (now including `merge --check`), SHA unchanged, rebuilt ROM boots in Mesen.

Suggested commit: `Terranigma phase 3: boot path, COP engine and code census`.

### Phase 4 — Text

Guide: 09 (string types, commands, dictionaries, raw dictionary words with `!`).


- [ ] 4.1 Dialogue renderer from the code (Phase 3): command bytes (`$C0`–`$FF` range per Data Crystal), dictionaries `$D2`/`$E5`/`$E6` at `0x12C5CD`–`0x12DE0F`, item names (`0x1285A4`) and descriptions, shop texts, region names.
- [ ] 4.2 `eu/stringTypes.json`: character map from `text_table.txt` (EU English), verified against the font at `0x368000` and against rendered text in Mesen; commands with operand sizes from the renderer; dictionaries as gaia-core `dictionaries` (guide 09).
- [ ] 4.3 Type every text table and string pool; text that rebuilds SHA-stable.
- [ ] 4.4 JP string type (hiragana/katakana modes, kanji prefixes) drafted from `text_table.txt` but applied only in Phase 11.
- Gate: SHA unchanged; dialogue of the first scenes reads correctly in `extracted/`.

Suggested commit: `Terranigma phase 4: text encoding, dictionaries and string tables`.

### Phase 5 — Compression and asset files

Guide: 10, 11 (check **every** class of data, write the result per class in `docs/code/compression.md`; round trip on every instance before any core codec), 13 (core change only after User's yes, regression on all baseroms in scratch copies).


- [ ] 5.1 Find the decompressor(s) from the scene loader and graphics upload calls (Phase 3), confirm with a Mesen breakpoint (source, destination, bytes consumed).
- [ ] 5.2 Compare with gaia-core `QuintetLZ` (§1.4): header variants (`00 00` word, sizes with bit 15), dictionary init and offset. If it differs, a `QuintetLZ` option or a new provider in gaia-core: **a core change, asked for first** (guide 13), opt-in, unit tests, regression over all baseroms.
- [ ] 5.3 Decoder in `scripts/analysis/` that computes the true consumed length of every stream; fix `end` values; round trip compress(expand(x)) = x on every stream or a recorded exception.
- [ ] 5.4 First `eu/files.json` under `system` with neutral names: sprite graphics, map graphics, map arrangements, palettes, font, music/samples (N-SPC, shared with IoG: `gaia-iog-baserom/docs/audio/spc-engine.md`); `fileTypes.json` gets the real types.
- Gate: every compressed file extracts without warnings, SHA unchanged (pinned layout), tile viewer spot check.

Suggested commit: `Terranigma phase 5: compression and first files.json`.

---

## 5. Later phases (outline)

| # | Phase | Result |
|---|---|---|
| 6 | Scene loader and its tables | Map metadata (`meta<>`-style commands as in IoG, if the loader confirms it), spawn lists, warps typed; files and blocks assigned to scenes |
| 7 | Remaining data and scripts | Stats tables (`0xDB92A`…), shops, actor scripts; no `Binary` left without a reason |
| 8 | Bank numbers and split pointers | `labels.json`, `rewrites.json` |
| 9 | Regroup into modules, movable blocks | Final block structure |
| 10 | Names, notes, docs | `docs/code/`, RAM names in `mnemonics.json` |
| 11 | JP region | Crosswalk from EU, `jp/` generated, own baseline gate, differences page |

---

## 6. Progress log

| Date | Step | Result |
|---|---|---|
| 2026-12-22 | Phase 0 setup | Repo structure, tools, configs, junction to gaia-core; `git init` |
| 2026-12-22 | Branch, boot test | Branch renamed `master` → `main` (no commits yet); boot test redone with GaiaMesen after the .NET update |
| 2026-12-22 | Walkthrough source | KeyBlade999 FAQ in `docs/walkthrough/sources/` adopted as primary (D5); live sources listed in §1.3b |
| 2026-12-22 | Plan aligned with the guide | Guide page per phase, baseline gate items, `.mcp.json`, coverage and boot scripts |
| 2026-12-22 | Phase 1 baseline | EU rebuild SHA-1 `911239b4…` = original; JP `f787672e…` = original; vectors read back equal |
