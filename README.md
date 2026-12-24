# @gaialabs/terranigma-baserom

GaiaLabs base ROM package for **Terranigma** (Europe, English) and **Tenchi Souzou** (Japan).

This package supplies the game-specific database that [gaia-core](https://github.com/Azarem/gaia-core) needs to extract and rebuild those ROMs, plus `baserom/` folders of patches applied on every rebuild. It is at the start of mapping: see `plans/mapping/mapping-action-plan.md` for the state of the work.

You need your own copy of the original ROMs. This repository does not include ROM images.

Questions, ideas or bug reports? Join the [GaiaLabs Discord](https://discord.com/invite/TbeN7YA2F7).

## Setup

1. Node.js 24 or newer (the scripts run TypeScript directly).
2. Clone and build [gaia-analysis](https://github.com/Azarem/gaia-analysis) next to this repository (`npm install`, `npm run build`): `package.json` links it as `file:../gaia-analysis` until it is on npm. Then run `npm install` here.

   In the GaiaLabs workspace, replace the installed core with a link to the local one:

   ```powershell
   New-Item -ItemType Junction -Path node_modules\@gaialabs\core -Target ..\gaia-core
   ```

3. Create `.env.local` (ignored by git) with the ROM paths. Use ROMs without a 512-byte copier header.

   ```
   ROM_PATH=C:/Games/SNES/Terranigma (Europe).sfc
   ROM_PATH_JP=C:/Games/SNES/Tenchi Souzou (Japan).sfc
   ```

## ROMs

| | Europe (English) | Japan |
|---|---|---|
| Header title | `TERRANIGMA P` | `TENCHI-JPN` |
| Game code | `AQTP`, maker `01` | `AQTJ`, maker `B4` |
| Layout | HiROM FastROM, 4 MiB | HiROM FastROM, 4 MiB |
| SHA-1 | `911239b4b21106ae4a284454d345c55554985525` | `f787672e766a43a73d9bd310fcb3c2cac024b227` |

## Database folders

| Folder | Module | ROM |
|---|---|---|
| `eu/` | `db` | Terranigma (Europe), the primary region |
| `jp/` | `jp` | Tenchi Souzou (Japan); shares structs, string types, groups and file types with `eu/` and overrides what differs |

The files in each folder are described in the gaia-core mapping guide (`gaia-core/docs/rom-mapping/README.md`).

## npm scripts

| Script | What it does |
|---|---|
| `npm run extract` / `extract:lt` | Extract the EU ROM into `./extracted` (`:lt` adds line-tracking tags) |
| `npm run extract-jp` / `extract-jp:lt` | Extract the JP ROM into `./extracted-jp` |
| `npm run rebuild` | Rebuild `./rebuilt/GaiaLabs-Terranigma.smc`, print SHA-1, write `rebuilt/layout.json` |
| `npm run rebuild-jp` | Rebuild `./rebuilt-jp/GaiaLabs-Terranigma-JP.smc` |
| `npm test`, `npm run test-jp` | Byte-exact test: rebuild the extract alone, pinned, and compare it with the original ROM |
| `npm run names -- <spec> [--dry-run]` / `names -- --check` | Add or rename labels in `eu/names/` |
| `npm run merge -- <spec> [--dry-run]` / `merge -- --check` | Block notes, part notes, comments in `notes/` |
| `npm run blocks -- <spec> [--dry-run]` | Regroup `eu/blocks.json` |
| `npm run audit` | Read-only coverage and reference report |

`names`, `merge`, `blocks` and `audit` are the `gaia-analysis` command of `@gaialabs/analysis`, set up in `gaia.config.ts`. Add `--region=jp` for Tenchi Souzou. `npx gaia-analysis help <command>` prints the options and the spec format; the guide for AI agents is `node_modules/@gaialabs/analysis/AGENTS.md`. This project's own rules for agents are in `AGENTS.md`.

## Related projects

- [gaia-core](https://github.com/Azarem/gaia-core): ROM processing engine (`@gaialabs/core`).
- `gaia-iog-baserom`, `gaia-blazer-baserom`: the other Quintet games, closest in engine.
- [gaia-analysis](https://github.com/Azarem/gaia-analysis): mapping and audit tools (`@gaialabs/analysis`).
- `gaia-brainlord-baserom`: another HiROM project with two regions.

## License

Licensed under the GNU General Public License, version 3 or (at your option) any later version (`GPL-3.0-or-later`); see [LICENSE](LICENSE).

Game data, and disassembly derived from the ROMs, belong to their respective rights holders and are not covered by this license.
