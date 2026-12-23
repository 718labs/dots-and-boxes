# Dots and Boxes

Two-player pass-and-play Dots and Boxes in the browser. Draw lines, claim
boxes, chain extra turns. Three board sizes (3×3, 5×5, 7×7), editable player
names and colors, undo, move history, and stats.

Client-only and installable as a PWA — plays offline, no account, game and
stats stay in your browser. Mobile-first; mouse, trackpad, and touch all work.

Part of the 718labs games collection. See `SPEC.md` for the full spec,
including the asset-version bump rule.

## Run locally

Any static server works, e.g. `python3 -m http.server` in this directory,
then open http://localhost:8000/.

## Tests

`npm test` and `npm run check` (Node, no dependencies).

## Deployment

GitHub Pages from `main`/root: https://718labs.github.io/dots-and-boxes/
