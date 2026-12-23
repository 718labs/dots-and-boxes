// Dots and Boxes engine — pure, immutable, DOM-free.
// AI-ready: legalMoves + applyMove + box side counts are all an opponent
// search needs later. Players are 0 and 1; box owner -1 means unclaimed.
//
// Board of `size` x `size` boxes has (size+1) x (size+1) dots.
// Horizontal edges: h[r][c], r in 0..size,   c in 0..size-1 (top/bottom of boxes)
// Vertical edges:   v[r][c], r in 0..size-1, c in 0..size   (left/right of boxes)
// A move is { type: "h" | "v", r, c }.

export const SIZES = [3, 5, 7];

export function createGame(size = 5) {
  if (!SIZES.includes(size)) throw new Error(`Unsupported size ${size}`);
  return {
    size,
    h: Array.from({ length: size + 1 }, () => Array(size).fill(false)),
    v: Array.from({ length: size }, () => Array(size + 1).fill(false)),
    boxes: Array.from({ length: size }, () => Array(size).fill(-1)),
    turn: 0,
    moves: [], // [{ type, r, c, player, claimed: [[br, bc], ...] }]
    over: false,
    winner: null, // 0 | 1 | "draw" | null
  };
}

export function scores(state) {
  const s = [0, 0];
  for (const row of state.boxes) for (const owner of row) if (owner >= 0) s[owner]++;
  return s;
}

export function boxesLeft(state) {
  return state.size * state.size - scores(state)[0] - scores(state)[1];
}

// How many of a box's four sides are drawn (0-4). 3 = one move from claimed.
export function boxSides(state, br, bc) {
  return (
    (state.h[br][bc] ? 1 : 0) +
    (state.h[br + 1][bc] ? 1 : 0) +
    (state.v[br][bc] ? 1 : 0) +
    (state.v[br][bc + 1] ? 1 : 0)
  );
}

export function isLegal(state, move) {
  if (state.over || !move) return false;
  const { type, r, c } = move;
  if (type === "h") return r >= 0 && r <= state.size && c >= 0 && c < state.size && !state.h[r][c];
  if (type === "v") return r >= 0 && r < state.size && c >= 0 && c <= state.size && !state.v[r][c];
  return false;
}

export function legalMoves(state) {
  const out = [];
  if (state.over) return out;
  for (let r = 0; r <= state.size; r++)
    for (let c = 0; c < state.size; c++) if (!state.h[r][c]) out.push({ type: "h", r, c });
  for (let r = 0; r < state.size; r++)
    for (let c = 0; c <= state.size; c++) if (!state.v[r][c]) out.push({ type: "v", r, c });
  return out;
}

// Boxes adjacent to an edge (1 on the border, 2 inside).
function adjacentBoxes(state, move) {
  const { type, r, c } = move;
  const out = [];
  if (type === "h") {
    if (r > 0) out.push([r - 1, c]); // box above: this edge is its bottom
    if (r < state.size) out.push([r, c]); // box below: this edge is its top
  } else {
    if (c > 0) out.push([r, c - 1]); // box left: this edge is its right
    if (c < state.size) out.push([r, c]); // box right: this edge is its left
  }
  return out;
}

// Apply a move, returning a NEW state, or null if illegal.
// Claiming one or two boxes keeps the turn (extra turn rule).
export function applyMove(state, move) {
  if (!isLegal(state, move)) return null;
  const next = {
    size: state.size,
    h: state.h.map((row) => row.slice()),
    v: state.v.map((row) => row.slice()),
    boxes: state.boxes.map((row) => row.slice()),
    turn: state.turn,
    moves: state.moves.slice(),
    over: false,
    winner: null,
  };
  next[move.type][move.r][move.c] = true;

  const claimed = [];
  for (const [br, bc] of adjacentBoxes(next, move)) {
    if (next.boxes[br][bc] === -1 && boxSides(next, br, bc) === 4) {
      next.boxes[br][bc] = state.turn;
      claimed.push([br, bc]);
    }
  }
  next.moves.push({ type: move.type, r: move.r, c: move.c, player: state.turn, claimed });

  if (boxesLeft(next) === 0) {
    next.over = true;
    const [a, b] = scores(next);
    next.winner = a === b ? "draw" : a > b ? 0 : 1;
  } else if (claimed.length === 0) {
    next.turn = 1 - state.turn;
  }
  // claimed > 0: same player moves again
  return next;
}

// Undo by replaying all but the last move. Returns same state if no moves.
export function undo(state) {
  if (state.moves.length === 0) return state;
  let s = createGame(state.size);
  for (const m of state.moves.slice(0, -1)) s = applyMove(s, m);
  return s;
}

export function moveNotation(move) {
  // Column letter of the edge's first dot, row number from the top.
  return `${move.type === "h" ? "—" : "|"}${"abcdefgh"[move.c]}${move.r + 1}`;
}

export function serialize(state) {
  return {
    size: state.size,
    moves: state.moves.map(({ type, r, c }) => ({ type, r, c })),
  };
}

export function deserialize(data) {
  if (!data || !SIZES.includes(data.size) || !Array.isArray(data.moves)) return null;
  let s = createGame(data.size);
  for (const m of data.moves) {
    const next = applyMove(s, m);
    if (!next) return null;
    s = next;
  }
  return s;
}
