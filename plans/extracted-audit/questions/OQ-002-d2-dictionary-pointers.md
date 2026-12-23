# OQ-002: two odd entries in the [D2 ##] dictionary pointer table

0x12C5CD–0x12C5FE (25 words, Data Crystal "[D2 ##] text compression dictionary pointers"): 23 words point into the D2 dictionary (`$C603`–`$C77F`), but entry 0 is `$0610` and entry 13 is `$061C`, which are not addresses in this bank's dictionary.

Open: are those two entries special codes (no dictionary word), or does the table start elsewhere? Settle from the text renderer (plan step 4.1).

Status: open (2026-12-22).
