# นักสู้โรงเรียนเดียว (Deaw School Fighter) — Antigravity Workspace Guide

## Repository & Deployment
- **GitHub Repo**: https://github.com/nongdeaw18/deaw-school-fighter
- **Branch**: `main`
- **Firebase Project**: `deaw-school-fighter` (Display Name: `deaw-school-fighter-tactic`)
- **Firebase RTDB URL**: `https://deaw-school-fighter-default-rtdb.asia-southeast1.firebasedatabase.app` (`config.js`)
- **Local Dev Server**: `node server/static.js` (`http://127.0.0.1:8081` or `8080`)

## Key Files
- `index.html` — Main UI, responsive full-screen mobile Chrome landscape (`@media (max-height: 520px)`), auto-fullscreen on first tap, `.ui13-*` / `.ui20-*` button classes, z-index HUD layers (`55–60`).
- `js/game-shell.js` — Core turn-based tactical battle engine, cutscene animations (`playCombatCutscene`), 8×10 sprite slicer (`assign8x10Frames`), Guardian teacher loader (`GUARDIAN_SHEET_FILE`), Cover DEF (`getPropCoverBonus`), Fog of War (`getEnemyVisibilityAlpha`), optional password/Guest login.
- `js/modes/school-props.js` — 20 School Barricade Props registry (10 liftable, 10 heavy) + BFS pathfinding spawn generator (`generateStageProps`).
- `js/modes/weather-fx.js` & `weather-overlay.css` — GPU-accelerated (`translate3d`) weather & 3-layer foreground system (`z-index: 15`, strictly behind HUD).
- `js/titles.js` — 300 Thai level-based titles/epithets.
- `config.js` — Firebase RTDB URL config.
- `style.css` — GPU-accelerated weather scroll keyframes and battle UI styles.

## Asset Layout
- **8×10 Sprite Sheets** (8 cols × 10 rows: `0=idle, 1=walk, 2=run, 3=attack, 4=skill, 5=hurt, 6=dead/KO, 7=jump, 8=dash, 9=guard`):
  - Players: `assets/characters/player/sheets/*.png`
  - Monsters: `assets/monsters/sheets-8x10/*.png`
  - Demon Lord Boss: `assets/bosses/sheets-8x10/demon-lord.png`
  - Guardian Teachers (8 subjects): `assets/teachers/stands/sheets-8x10/*.png` (`pe`→`sport.png`, `language`→`eng.png`, `science` uses 8×7 fallback)
  - Pets (6): `assets/pets/*.png`
- **Element Ring VFX (4×2)**: `assets/effects/auras/{earth,water,wind,fire,light,dark}.jpg`
- **20-Button UI Pack**: `assets/ui/btn20/*.png` (`290×98 px` each)
- **15 UI Frames/Badges**: `assets/ui/frames/*.png`
- **School Props (5×2)**: `assets/props/{liftable-5x2,heavy-5x2}.png`
- **3-Layer Foreground & Weather (1280×720)**: `assets/foreground/*.png`, `assets/weather/*.png`
- **Game Logo & Favicon**: `assets/branding/game-logo.png`

## Current State & Next Ideas
- Ready to open `C:\Users\admin\.gemini\antigravity\scratch\deaw-school-fighter` as the active workspace in Antigravity.
- Optional future upgrades:
  - Enable GitHub Pages (`Settings → Pages → Branch: main`) for `https://nongdeaw18.github.io/deaw-school-fighter/`.
  - Wire 8×10 `science.png` sheet when available.
  - Compress older legacy assets under `assets/teachers` & `assets/characters` to WebP for even faster loading.
  - Re-enable Lift/Throw (`#btn-prop-act`) when ready for interactive prop throwing.
