# OQ-001: the "map metadata pointers" at 0x6959C

Data Crystal (`docs/datacrystal/rom_map.txt`) calls 0x6959C–0x6A28B "Map metadata pointers" and 0x6A28C–0x6A504 "internal pointers".

## Settled (2026-12-22, ROM read and code read)

- **Format:** 1,104 entries of 3 bytes, each a 24-bit long pointer. 201 entries are `$00:0002` (empty). The other 903 are all different and all land inside the five "Map metadata" ranges of Data Crystal: `$D0:` → 0x100000, `$9A:` → 0x1A8000, `$DB:` → 0x1B0000, `$EE:` → 0x2E0000, `$B5:` → 0x358000 (counts 147, 199, 275, 166, 116). Several start at `$xx:8002` or `$xx:0002`, so each metadata range probably begins with a 2-byte header.
- **Reader:** the routine at 0x06900E (`$86:900E`, still `Binary`): `REP #$20 / LDA $047E / CLC / ADC $0480 / TAX / LDA $86:959C,X / STA $62 / LDA $86:959E,X / STA $64 / LDY #0 / SEP #$20 / RTS`. So the index is `$7E047E + $7E0480` in bytes, and the pointer ends up in `$62–$64`.
- **Index:** Mesen (`scripts/analysis/scene-watch.mjs`, 2026-12-22) shows every scene change writing the id to `$047E`, the id again to `$0480`, then id × 2 to `$0480`; so the byte index `$047E + $0480` is id × 3 and **entry n of the table is scene id n**. `$047E` is the scene id. Seen from power-on into a new game: `$001` (power-on), `$022` (intro, the planet), `$004`, `$129` (after the file screen), `$00F` (Ark's room in Crysta, where the new game starts). All five have non-empty entries. The last non-empty entry is id `$44F`, so ids run `$000`–`$44F` with gaps.

## Open

- The "internal pointers" table at 0x6A28C (starts `04 00 00`, then 3-byte pointers into `$9A:`): its own reader.
- `$0480` holds id × 2 after the change: whether other code uses it as a word index into id-sized tables.
- The exec watch on `$86:9018` never fired from power-on to Ark's room, so another routine (or a mirror) reads the table on a scene change; find it in Phase 3.

Status: format and index settled 2026-12-22; side questions open.
