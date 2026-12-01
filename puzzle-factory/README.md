# चला खेळूया · puzzle factory

Builds the daily puzzle files (one self-contained HTML per day) from the live templates. Not part of the website build.

## What is here

| Folder / file | What it holds |
|---|---|
| `templates/` | The latest live file of every puzzle type (22 types). Each new month's files are made by swapping the content inside these, so the shell (loader, logo strip, sounds, timer, result screen, sharing, completion tracking) stays identical. |
| `engines/` | The four types first built in Dec 2026 (काडी हलवा, नदी पार, घड्याळाचे कोडे, खोटं नाणं): CSS, HTML and JS that slot into the रिक्षा कोंडी shell. |
| `pics/` | The two सरकते चित्र pictures (SVG source and WebP). |
| `build.py` | Patches a template for each day: details block (ck-meta), level chip, dated save key, content, counts in the result text. `PLAN` lists the days. |
| `pool.py`, `cwgen.py` | Word pool with clues, and the 7×7 grid builder for शब्दकोडे and शब्दपेरणी (every run in the grid is a real word). |
| `gens.py` | Generators and checkers: अक्षर-सुडोकू (unique solution), शब्दशोध (each word exactly once, 8 directions), रिक्षा कोंडी (exact minimum moves), काडी हलवा (one answer only), तर्क-तक्ता (one answer only), नदी पार. |
| `test.py` | Opens every built file in Chrome with the site's real bridge script, solves it through the screen and checks that "completed" reaches the site with time, mistakes and hints. |

The month's content (`content.py`) and generated grids (`data/*.json`) are kept out of this public repo so answers are not visible before the puzzles go live. Each month's answer keys are written into that month's plan in the claude.ai project "chala _ kheluya"; to fix a built puzzle later, edit its HTML directly.

## Make a month

1. Put the month's `content.py` next to `build.py`, and the generated grids in `data/`.
2. `python3 build.py` → files in `out/`.
3. Make `bridge.js` for testing: from the repo root, `node --experimental-strip-types -e "import('./src/lib/bridge.ts').then(m=>require('fs').writeFileSync('puzzle-factory/bridge.js', m.bridgeScript('https://kheluya.in/k/1','p1:')))"`.
4. `python3 test.py` → every file should report `completed`.

## Adding a new puzzle type

1. Register it with a migration in `supabase/migrations/` (slug, names, about, 4-line how-to, tile, sort order, `is_quick = false`). Example: `20261201160000_logic_types_4.sql`.
2. Apply the migration in Bolt.
3. Write `engines/<slug>.css`, `.body.html`, `.js` and add it to `NEW` in `build.py`.
