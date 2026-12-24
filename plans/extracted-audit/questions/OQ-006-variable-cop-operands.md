# OQ-006: COP commands with operand lists of no fixed length

COP `$09`, `$22` and `$47` read a list whose length depends on its own bytes (handlers `$80:8695`, `$80:8CD8`,
`$80:963A`; evidence in `plans/mapping/specs/cop-manual.json`, field `why`).

Settled 2026-12-24: gaia-core copdef list parts (`repeat` with `count` or `until`, added with User's yes, core doc 06).
- `$09`: condition words up to one with bit 15 set or the top four bits clear, then `&Code`.
- `$47`: the same words, no pointer.
- `$22`: low byte, high byte, then one `&Code` per index.

`scripts/import/cop-lists-spec.mjs` joined the 188 lists to their Code parts (`plans/mapping/specs/cop-lists.json`,
`npm run blocks`); census-types typed 3,272 never-run labels that now decode as garbage `Binary`
(`plans/mapping/cop-lists-types.md`). Byte-exact test passes.

Status: closed (2026-12-24).
