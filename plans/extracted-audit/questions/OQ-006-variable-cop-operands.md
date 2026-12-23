# OQ-006: COP commands with operand lists of no fixed length

COP `$09`, `$22` and `$47` read a list whose length depends on its own bytes (the handlers loop over `[$36]` until a
terminator; see `plans/mapping/specs/cop-manual.json`, field `why`). gaia-core copdef has no part type for such a
list, so they are written as `[]` with `halt`: the extraction stops decoding after the id and the list stays in a
Binary part (about 190 sites in the code/data log).

Options: a core part type for a terminated list (needs User's yes, core is not changed without it), or a per-site
Binary split as now.

Status: open (2026-12-23); asked User whether core may be extended.
