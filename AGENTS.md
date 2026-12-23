# Working in gaia-terranigma-baserom

Rules for AI agents (and people) mapping Terranigma here. Read these first, then:

1. `node_modules/@gaialabs/analysis/AGENTS.md`: the mapping tools (`audit`, `names`, `merge`, `blocks`), their rules, the gate and every spec format. `npx gaia-analysis help <command>` prints one section.
2. `plans/mapping/mapping-action-plan.md`: where the work stands, conventions (§0), decisions (§2) and the next steps.
3. `gaia-core/docs/rom-mapping/`: the ROM mapping guide (method per phase). Where it describes the old per-project tools in `src/`, the gaia-analysis guide wins.

## Rules

- Names, notes, comments and the block structure change only through `npm run names`, `npm run merge` and `npm run blocks`, always with `--dry-run` first. Never write a script or edit `eu/names/`, `notes/` or `blocks.json` by hand for something these commands do. If a command cannot do what is needed, stop and describe the missing feature: the tools live in the `gaia-analysis` repository and change only with User's yes.
- Run the gate after each step: `npm run extract:lt`, `npm test` (byte-exact, must pass), `npm run rebuild` (must build; its SHA-1 may differ from the original, compare it with earlier normal rebuilds), `npm run merge -- --check`, `npm run names -- --check`. JP: `extract-jp:lt`, `npm run test-jp`, `rebuild-jp`, and `--region=jp` on the checks. Names and notes never change either SHA-1.
- Two builds: the byte-exact test pins everything at its original place; the normal build may drop filler, ship assets decompressed and reorder blocks. Organize `blocks.json` for the normal build and keep the test passing; never set `pinnedLayout` in `config.json` to pass the test.
- Never compare bytes or locations of the original ROM with a rebuilt ROM, except through the byte-exact test (`npm test`, `npm run test-jp`). The rebuilt ROM may place data elsewhere: use `rebuilt/layout.json` for rebuilt locations.
- Scripts are Node only, no Python. Read-only analysis goes in `scripts/analysis/`, generators that write specs or seed files in `scripts/import/`. Scratch work goes outside the repository.
- Never invent game facts (places, people, items, songs). Use the ROM's own text, the manual or a cited source (`docs/walkthrough/`, `docs/datacrystal/`); otherwise a neutral id and an open question in `plans/extracted-audit/questions/`.
- Walkthrough sources are copyrighted: write facts with a citation (section tag or URL), never copied prose.
- No change to `@gaialabs/core` or `@gaialabs/analysis` without User's explicit yes.
- Agents never commit or push. ROM images, saves and `.env.local` are never committed.
