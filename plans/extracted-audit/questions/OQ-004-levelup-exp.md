# OQ-004: level-up EXP in the ROM differs from the FAQ

0x0DB92A–0x0DBB5A (561 bytes, Data Crystal "Level-up stats data") reads as 51 records of 11 bytes: a 24-bit EXP threshold, then HP, STR, DEF, Luck as 16-bit words. HP/STR/DEF/Luck of levels 1–5 equal KeyBlade999's table (`TERRA_15`: 28/3/2/3, 33/4/3/4, 39/4/4/5, 47/5/5/6, 52/6/5/7). The EXP thresholds do not: the ROM has 0, 56, 288, 592, 1072 … where the FAQ has 0, 38, 120, 250, 430.

Open: is the FAQ's EXP from another version (US NTSC), is the field something other than total EXP, or is the record layout different? Settle in Phase 7 from the level-up code; the FAQ cannot settle it.

Status: open (2026-12-22).
