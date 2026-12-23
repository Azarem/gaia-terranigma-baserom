# OQ-007: COP operand layouts read by hand but not confirmed

- `$C2`–`$C5`, `$C7`–`$CA`: written as one `&Code` (2-byte address in the current bank); the handlers store it as a
  resume address, but few sites ran in the log.
- `$CE`: Word, Word, Word, Byte, Word from the handler reads; only a handful of executed sites.
- `$EC`: the handler reads two long addresses (`[$66]`, `[$6A]`) and two bytes. Written as Word+Byte twice, not
  Address: as Address the rebuild wrote the bank of `$CF:18BE` as `$0F` (6 bytes differed in the byte-exact test).
  Typing them as Address needs the bank kept (a core question) or the targets mapped first.

Evidence per command: `plans/mapping/specs/cop-manual.json`. Settle when the actor scripts are typed (Phase 4) or
when the COP commands get names.

Status: open (2026-12-23).
