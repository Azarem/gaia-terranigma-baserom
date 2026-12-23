# Walkthrough crosswalk

Links the walkthrough's areas (`docs/walkthrough/places.md`, KeyBlade999) to scene groups in `eu/groups.json` and their main scene ids (`docs/scenes.md`). The group of a scene comes from `plans/mapping/specs/scene-groups.json` (written by `scripts/import/scene-groups.mjs`); the ids come from the game's own place-name banners. Group ranges are provisional until Phase 6 reads the exits. Status 2026-12-22.

| Walkthrough area (FAQ tag / line) | Group | Main scenes (banner) |
|---|---|---|
| Crysta (`TERRA_41`, 255; `TERRA_41_END`; final visit 6973) | `crysta` | `$00A` Crysta, `$00D` Elder's, `$013` Weaver's, `$017` Mill, `$01B` Domicile, `$01D` Magishop, `$01E` Merchant, `$01F` Fortunes; Pandora's Box `$041`–`$044`; new game starts in `$00F` |
| Towers 1–5 (`TERRA_41`, 351–991) | `underworld` | `$100` Tower 1, `$107` Tower 2, `$10E` Tower 3, `$115` Tower 4, `$11C` Tower 5 |
| Hole, Portal (1190, 1223, 6944) | `underworld` | `$127` Hole, `$128` Portal |
| Polynese, Mu dungeons (`TERRA_41_PN`, `TERRA_41_MU`) | not found yet | `$2BC` Polynese is the surface island (`field_areas`); the Underworld dungeons are probably among `unsorted` or `underworld` |
| Amazon Ruins (1239) | probably `cavern_12c` | `$12C` Cavern; the FAQ name is not a banner |
| Evegreen, Great Ra Tree (`TERRA_421`) | `evegreen` | `$046`–`$048` Evegreen |
| Sanctuar, Kingnest, Windvale (`TERRA_422`, `TERRA_423`) | `sanctuar` | `$04C`/`$04E` Sanctuar, `$04D` Kingnest, `$050` Windvale |
| Grecliff (1666) | `grecliff` | `$147` Grecliff |
| Zue, Rainfall Altars (1955) | `zue` | `$15E` Zue, `$16C`–`$16E` Altar 1–3 |
| Safarium (2260, 2396) | `safarium` | `$053` Safarium, `$054` Lion Den |
| Canyon (2298) | `canyon` | `$212` Canyon |
| Indus River (2455) | `indus_river` | `$38C`, `$38D` Indus R |
| Eklemata (2473) | `eklemata` | `$172` Eklemata |
| Lhasa (2750, 6100) | `lhasa` | `$079` Lhasa |
| Louran mirage and ruins (2791, 2841) | `louran` | `$061` Louran, `$1A4` Louran, `$1BD`/`$1C6` Ruins |
| Neotokio (3103, 6385) and its sewers | `neotokio`, `sewer` | `$3D8` Neotokio; `$24E` Sewer |
| Nomads', Teklama Desert (3204, 3220) | `nomads`, `field_areas` | `$088` Nomads'; `$206` Taklama (the game's spelling) |
| Loire, Loire Castle (3243–3664, 5036, 5386) | `loire`, `loire_castle` | `$0BE`/`$0F0` Loire; castle rooms `$09C`–`$0BD` (Quarters, Library, Princess, King …) |
| Mush (3362) | `field_areas` | `$2CA` Mush |
| Norfest Forest, Storkholm (3444, 3566, 6564) | `norfest`, `storkolm` | `$1A2` Norfest, `$195` Bridge, `$1F4` Storkolm (the game's spelling), `$1F7` Elle's |
| Litz (3734, 4152, 5063, 6253) | `litz` | `$38E`, `$399` Litz |
| Quatro's (3777) | `nomads` | `$08C` Quatro's |
| Sylvain Castle (3800) | probably `castle_1d6` | `$1D6` Castle (Hall, Library, Chapel, Royalty …) |
| Freedom (4234, 4342, 5102, 5746) | `freedom` | `$34B`, `$356`, `$36F`, `$3AA` Freedom (one per town stage) |
| Nirlake (4416, 6151, 6167) | `nirlake` | `$3AE`, `$3BA` Nirlake |
| Gumin, Colorado River, Guiana (4482–4518) | `field_areas`, `tollgate` | `$2D2` Gumin, `$078` Colo. R, `$208` Guiana |
| Stopovers, Penginea (4606, 4619, 6321) | `stopovers`, `penginea` | `$415`–`$419` Stopover, `$095` Penginea |
| Liotto, Mermaid Tower (4654, 4730) | `liotto` | `$3AB`/`$3BC` Liotto; Mermaid Tower not found yet |
| Oasis/Caravan (4979) | `nomads` | `$090` Caravan |
| Suncoast (4992, 6204) | `suncoast` | `$3EC`, `$3FA` Suncoast |
| Great Lake Caverns (5155) | `great_lake_caverns` | ends at `$24C` (Hiterodon boss) |
| Yunkou (5447) | `yunkou` | `$3C8`, `$3CE` Yunkou |
| Dragoon Castle (5536) | probably `dark_castle_41e` | no banner |
| Mosque (5843) | `mosque` | `$40C` Mosque |
| Dr. Beruga's Lab (5885) | `beruga_lab` | `$226` Elevator, `$227` Lab 1F |
| Sahara, Airsrock, Astarica (6303–6351) | `field_areas`, `underworld` | `$27A` Sahara, `$209` Airsrock, `$125` Astarica |
| Dr. Beruga's Lab Tower (6661) | `labtower` | `$258` Labtower |
| Dr. Beruga's Airship (6775) | `airship` | `$28A`–`$296` |
| Gaia Stone (6990) | not found yet | probably among `unsorted` (`$27B`–`$282`) |

Not in the FAQ's area list but in the ROM: Tollgate, Molly's, Crashpad, Poultry (`$071`–`$076`), Dryvale (`$205`), Gobi (`$207`), Tower (`$21C`), the Quintet office rooms in Loire (`$328`–`$32E`: Dev. Dept, Sound, General, Quintet, Pres., Planning, Graphic).
