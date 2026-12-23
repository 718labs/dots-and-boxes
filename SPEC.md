# Dots and Boxes — SPEC

718labs game. Client-only, zero-build vanilla HTML/CSS/ES modules.
Live target: https://718labs.github.io/dots-and-boxes/ (GitHub Pages, `main`/root).

## Standard (Akito, Dec 23, 2026)
- Model after Five Dice / Five Letters / Solitaire style guide: deep slate,
  emerald, amber; Space Grotesk / Inter / JetBrains Mono.
- Mobile-first, responsive, modern, clean, a bit gamey. No horizontal scroll.
- Mouse/trackpad and mobile/tablet touch both work: unified Pointer Events,
  hover preview gated to fine pointers, never required.
- No server-side components. All state in localStorage.
- Airport-family design target: offline pass-and-play, quick to learn, replayable.

## Game
- Two-player pass-and-play. Editable names; tap color chip to cycle player
  color (emerald/amber/sky/crimson/violet, always distinct).
- Board sizes 3×3, 5×5 (default), 7×7 boxes. Changing size mid-game confirms.
- Draw one edge per turn; completing a box claims it and grants an extra turn;
  one edge can claim two boxes. Most boxes wins. Odd board sizes cannot draw;
  engine still computes "draw" for a future even size.
- SVG board with coordinate-based nearest-edge picking (fat-finger accurate on
  phones, precise with a mouse). Hover preview shows the edge in the current
  player's color. Last move highlighted amber; claimed boxes filled with the
  owner's color and initial.
- Undo (replay-based, exact incl. extra turns; undoing a finished game
  un-counts its stats), restart/rematch/review board, move history with
  notation (—c3 / |c3) and box claims.
- Save/resume in-progress game; stats: games, wins per player, draws, boxes
  claimed per player, biggest margin.
- Web Audio sounds with mute (edge, claim, win). Themes: dark / felt / light.
- Rules dialog with permanent "Install on your phone" section.

## Engine (`src/engine.js`)
Pure, immutable, DOM-free. `createGame(size)`, `legalMoves`, `isLegal`,
`applyMove` (returns new state or null; claim keeps turn), `undo` (replay),
`scores`, `boxesLeft`, `boxSides` (0–4, for future AI chain analysis),
`serialize`/`deserialize` (move list only; corrupt data rejected).
AI-ready: an opponent search needs only `legalMoves` + `applyMove` + `boxSides`.
AI opponent is a later upgrade; v1 is pass-and-play only.

## PWA
- `manifest.webmanifest`: standalone, 192/512 any + 512 maskable icons.
- `sw.js`: precaches app shell, cache-first static, network-first navigation
  with cache fallback, old-cache cleanup. Offline play after first load.
- Install button via `beforeinstallprompt`; iOS Share → Add to Home Screen hint.
  Dismissible, remembered per game, hidden when standalone.

## Asset versioning
CSS/JS entry URLs carry `?v=YYYYMMDD-<short-sha>` (current `20261223-d07b001`).
**Bump the version on every CSS/JS change**, and bump the `sw.js` CACHE name
to match (`dots-and-boxes-<version>`), or installed PWAs keep serving stale code.
Internal module imports (`engine.js`) stay unversioned and are precached as-is.

## Tests
`npm test` — engine (sizes, turn alternation, illegal moves, claim + extra
turn, double claim, win, undo, immutability, serialize round-trip, random
playouts all sizes) and PWA wiring (manifest shape, icons exist, versioned
assets match SW cache, install instructions present, Pointer Events + hover
gating). `npm run check` — syntax check app/engine/pwa/sw.

## Files
`index.html`, `SPEC.md`, `README.md`, `package.json`, `.nojekyll`,
`manifest.webmanifest`, `sw.js`, `src/app.js`, `src/engine.js`, `src/pwa.js`,
`src/styles/tokens.css`, `src/styles/app.css`, `tests/engine.test.mjs`,
`tests/pwa.test.mjs`, icons (`favicon.ico`, `favicon-32.png`,
`apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-512.png`).
