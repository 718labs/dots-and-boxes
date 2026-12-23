import "./pwa.js?v=20261223-d07b001";
import {
  createGame, applyMove, undo, legalMoves, scores, boxesLeft,
  moveNotation, serialize, deserialize,
} from "./engine.js";

const SAVE_KEY = "dots-and-boxes-save";
const STATS_KEY = "dots-and-boxes-stats";
const PREFS_KEY = "dots-and-boxes-prefs";
const PALETTE = [
  { name: "Emerald", value: "#10B981" },
  { name: "Amber", value: "#F59E0B" },
  { name: "Sky", value: "#38BDF8" },
  { name: "Crimson", value: "#F43F5E" },
  { name: "Violet", value: "#A78BFA" },
];
const THEMES = ["dark", "felt", "light"];
const $ = (id) => document.getElementById(id);

let prefs = load(PREFS_KEY, {
  names: ["Player 1", "Player 2"], colors: [0, 1], size: 5,
  theme: "dark", sound: true,
});
let stats = load(STATS_KEY, { games: 0, wins: [0, 0], draws: 0, boxes: [0, 0], biggestMargin: 0 });
let state = createGame(prefs.size);
let counted = false; // current finished game already added to stats
let reviewing = false;
let preview = null; // hovered edge {type,r,c} (fine pointers only)

function load(key, fallback) {
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(key)) }; }
  catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}
function persist() {
  save(PREFS_KEY, prefs);
  save(SAVE_KEY, { game: serialize(state), counted });
}

// ---- sound (Web Audio, no assets) ----
let audio = null;
function tone(freq, dur = 0.09, delay = 0, type = "sine", gain = 0.12) {
  if (!prefs.sound) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(audio.destination);
    osc.start(t); osc.stop(t + dur);
  } catch {}
}
const sndEdge = () => tone(520, 0.06, 0, "triangle", 0.08);
const sndClaim = (n) => { tone(659, 0.12); tone(880, 0.14, 0.07); if (n > 1) tone(1175, 0.16, 0.14); };
const sndWin = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, i * 0.11));

// ---- board rendering (SVG, coordinate picking for fat-finger accuracy) ----
const PAD = 34, CELL = 100;
const pt = (i) => PAD + i * CELL;

function edgeEnds(move) {
  const { type, r, c } = move;
  return type === "h"
    ? [pt(c), pt(r), pt(c + 1), pt(r)]
    : [pt(c), pt(r), pt(c), pt(r + 1)];
}

function render() {
  const n = state.size;
  const dim = n * CELL + PAD * 2;
  const last = state.moves[state.moves.length - 1];
  let svg = `<svg viewBox="0 0 ${dim} ${dim}" role="img" aria-label="Dots and Boxes board, ${n} by ${n}">`;

  // claimed boxes
  for (let br = 0; br < n; br++) for (let bc = 0; bc < n; bc++) {
    const owner = state.boxes[br][bc];
    if (owner < 0) continue;
    const color = PALETTE[prefs.colors[owner]].value;
    svg += `<rect class="box-fill" x="${pt(bc) + 5}" y="${pt(br) + 5}" width="${CELL - 10}" height="${CELL - 10}" rx="12" fill="${color}"/>`;
    const initial = (prefs.names[owner] || "?").trim().charAt(0).toUpperCase() || "?";
    svg += `<text class="box-initial" x="${pt(bc) + CELL / 2}" y="${pt(br) + CELL / 2}" font-size="42">${initial}</text>`;
  }

  // preview edge (hover, mouse/trackpad)
  if (preview && !state.over) {
    const [x1, y1, x2, y2] = edgeEnds(preview);
    svg += `<line class="edge-line preview" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="13" style="--preview-color:${PALETTE[prefs.colors[state.turn]].value}"/>`;
  }

  // drawn edges
  for (const m of state.moves) {
    const [x1, y1, x2, y2] = edgeEnds(m);
    const cls = m === last ? "edge-line drawn last" : "edge-line drawn";
    svg += `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="13"/>`;
  }

  // dots on top
  for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) {
    svg += `<circle class="dot" cx="${pt(c)}" cy="${pt(r)}" r="10"/>`;
  }
  svg += "</svg>";
  $("board").innerHTML = svg;

  // HUD
  const s = scores(state);
  for (const p of [0, 1]) {
    $(`score-${p}`).textContent = s[p];
    $(`chip-${p}`).style.background = PALETTE[prefs.colors[p]].value;
    const card = $(`card-${p}`);
    card.classList.toggle("active", !state.over && state.turn === p);
    card.style.setProperty("--active-color", PALETTE[prefs.colors[p]].value);
  }
  $("turn-label").textContent = state.over
    ? "Game over"
    : `${prefs.names[state.turn]} to move · ${boxesLeft(state)} left`;
  document.querySelectorAll(".size-btn").forEach((b) =>
    b.classList.toggle("active", Number(b.dataset.size) === state.size));
  $("undo-btn").disabled = state.moves.length === 0;

  // history
  $("move-count").textContent = state.moves.length ? `(${state.moves.length})` : "";
  $("history").innerHTML = state.moves.map((m) => {
    const who = (prefs.names[m.player] || "?").trim().charAt(0).toUpperCase();
    const claim = m.claimed.length ? ` +${m.claimed.length} box${m.claimed.length > 1 ? "es" : ""}` : "";
    return `<li>${who} ${moveNotation(m)}${claim}</li>`;
  }).join("");

  // game-over overlay
  const overlay = $("over-overlay");
  if (state.over && !reviewing) {
    $("over-title").textContent =
      state.winner === "draw" ? "It's a draw!" : `${prefs.names[state.winner]} wins!`;
    $("over-detail").textContent = `${prefs.names[0]} ${s[0]} — ${s[1]} ${prefs.names[1]} · ${n} × ${n} grid`;
    overlay.hidden = false;
  } else {
    overlay.hidden = true;
  }
}

// ---- picking: nearest undrawn edge to the pointer, within reach ----
function pickEdge(event) {
  const svg = $("board").querySelector("svg");
  if (!svg) return null;
  const rect = svg.getBoundingClientRect();
  const dim = state.size * CELL + PAD * 2;
  const x = ((event.clientX - rect.left) / rect.width) * dim;
  const y = ((event.clientY - rect.top) / rect.height) * dim;
  let best = null, bestDist = CELL * 0.45;
  for (const m of legalMoves(state)) {
    const [x1, y1, x2, y2] = edgeEnds(m);
    const dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    const dist = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
    if (dist < bestDist) { bestDist = dist; best = m; }
  }
  return best;
}

function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 2200);
}

function countStats(sign) {
  const s = scores(state);
  stats.games += sign;
  stats.boxes[0] += sign * s[0];
  stats.boxes[1] += sign * s[1];
  if (state.winner === "draw") stats.draws += sign;
  else stats.wins[state.winner] += sign;
  if (sign > 0) stats.biggestMargin = Math.max(stats.biggestMargin, Math.abs(s[0] - s[1]));
  save(STATS_KEY, stats);
}

function play(move) {
  const next = applyMove(state, move);
  if (!next) return;
  const claimed = next.moves[next.moves.length - 1].claimed.length;
  state = next;
  preview = null;
  reviewing = false;
  if (state.over && !counted) { countStats(1); counted = true; sndWin(); }
  else if (claimed) { sndClaim(claimed); toast(`${prefs.names[state.turn]} claimed ${claimed > 1 ? "two boxes" : "a box"} — go again!`); }
  else sndEdge();
  persist();
  render();
}

function newGame(size = state.size) {
  state = createGame(size);
  counted = false;
  reviewing = false;
  preview = null;
  prefs.size = size;
  persist();
  render();
}

// Unified Pointer Events: mouse, trackpad, touch, pen in one path.
$("board").addEventListener("pointerdown", (e) => {
  if (state.over) return;
  e.preventDefault();
  const move = pickEdge(e);
  if (move) play(move);
});
$("board").addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse" && e.pointerType !== "pen") return; // hover preview only
  const move = state.over ? null : pickEdge(e);
  const changed = JSON.stringify(move) !== JSON.stringify(preview);
  if (changed) { preview = move; render(); }
});
$("board").addEventListener("pointerleave", () => {
  if (preview) { preview = null; render(); }
});

$("undo-btn").addEventListener("click", () => {
  if (state.moves.length === 0) return;
  if (state.over && counted) { countStats(-1); counted = false; }
  state = undo(state);
  reviewing = false;
  preview = null;
  persist();
  render();
});
$("restart-btn").addEventListener("click", () => {
  if (state.moves.length && !state.over && !confirm("Restart this game?")) return;
  newGame();
});
$("rematch-btn").addEventListener("click", () => newGame());
$("review-btn").addEventListener("click", () => { reviewing = true; render(); });

document.querySelectorAll(".size-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const size = Number(btn.dataset.size);
    if (size === state.size) return;
    if (state.moves.length && !state.over && !confirm(`Start a new ${size} × ${size} game?`)) return;
    newGame(size);
  });
});

for (const p of [0, 1]) {
  $(`name-${p}`).addEventListener("input", (e) => {
    prefs.names[p] = e.target.value;
    persist();
    render();
  });
  $(`chip-${p}`).addEventListener("click", () => {
    let next = prefs.colors[p];
    do { next = (next + 1) % PALETTE.length; } while (next === prefs.colors[1 - p]);
    prefs.colors[p] = next;
    toast(`${prefs.names[p]}: ${PALETTE[next].name}`);
    persist();
    render();
  });
}

$("theme-btn").addEventListener("click", () => {
  prefs.theme = THEMES[(THEMES.indexOf(prefs.theme) + 1) % THEMES.length];
  document.documentElement.dataset.theme = prefs.theme;
  persist();
});
$("sound-btn").addEventListener("click", () => {
  prefs.sound = !prefs.sound;
  $("sound-btn").textContent = prefs.sound ? "♪" : "∅";
  persist();
  if (prefs.sound) sndEdge();
});
$("rules-btn").addEventListener("click", () => $("rules-dialog").showModal());
$("stats-btn").addEventListener("click", () => {
  const rows = [
    ["Games finished", stats.games],
    [`${prefs.names[0]} wins`, stats.wins[0]],
    [`${prefs.names[1]} wins`, stats.wins[1]],
    ["Draws", stats.draws],
    [`Boxes claimed by ${prefs.names[0]}`, stats.boxes[0]],
    [`Boxes claimed by ${prefs.names[1]}`, stats.boxes[1]],
    ["Biggest winning margin", stats.biggestMargin],
  ];
  $("stats-body").innerHTML = rows
    .map(([k, v]) => `<div class="stat-row"><span>${k}</span><strong>${v}</strong></div>`)
    .join("");
  $("stats-dialog").showModal();
});
document.querySelectorAll("[data-close]").forEach((b) =>
  b.addEventListener("click", () => b.closest("dialog").close()));

// ---- init: restore prefs + saved game ----
document.documentElement.dataset.theme = prefs.theme;
$("sound-btn").textContent = prefs.sound ? "♪" : "∅";
$("name-0").value = prefs.names[0];
$("name-1").value = prefs.names[1];
try {
  const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
  const restored = saved && deserialize(saved.game);
  if (restored) { state = restored; counted = !!saved.counted; }
} catch {}
render();
