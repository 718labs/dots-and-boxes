import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createGame, applyMove, undo, legalMoves, isLegal, scores, boxesLeft,
  boxSides, serialize, deserialize, SIZES,
} from "../src/engine.js";

const play = (state, moves) => moves.reduce((s, m) => {
  const next = applyMove(s, m);
  assert.ok(next, `move ${JSON.stringify(m)} should be legal`);
  return next;
}, state);

test("sizes and initial state", () => {
  for (const size of SIZES) {
    const s = createGame(size);
    assert.equal(boxesLeft(s), size * size);
    assert.deepEqual(scores(s), [0, 0]);
    assert.equal(s.turn, 0);
    // edges: 2 * size * (size + 1)
    assert.equal(legalMoves(s).length, 2 * size * (size + 1));
  }
  assert.throws(() => createGame(4));
});

test("turn alternates when no box is claimed", () => {
  let s = createGame(3);
  s = play(s, [{ type: "h", r: 0, c: 0 }]);
  assert.equal(s.turn, 1);
  s = play(s, [{ type: "v", r: 0, c: 0 }]);
  assert.equal(s.turn, 0);
});

test("illegal moves are rejected", () => {
  let s = createGame(3);
  s = play(s, [{ type: "h", r: 0, c: 0 }]);
  assert.equal(applyMove(s, { type: "h", r: 0, c: 0 }), null); // already drawn
  assert.equal(applyMove(s, { type: "h", r: 4, c: 0 }), null); // out of range
  assert.equal(applyMove(s, { type: "v", r: 0, c: 4 }), null);
  assert.equal(applyMove(s, { type: "x", r: 0, c: 0 }), null);
  assert.equal(isLegal(s, null), false);
});

test("completing a box claims it and grants an extra turn", () => {
  // Box (0,0) on 3x3: top h0,0 / left v0,0 / right v0,1, then bottom h1,0.
  let s = createGame(3);
  s = play(s, [
    { type: "h", r: 0, c: 0 }, // P0
    { type: "v", r: 0, c: 0 }, // P1
    { type: "v", r: 0, c: 1 }, // P0
  ]);
  assert.equal(boxSides(s, 0, 0), 3);
  assert.equal(s.turn, 1);
  s = play(s, [{ type: "h", r: 1, c: 0 }]); // P1 claims
  assert.deepEqual(scores(s), [0, 1]);
  assert.equal(s.boxes[0][0], 1);
  assert.equal(s.turn, 1, "claimer moves again");
  assert.deepEqual(s.moves.at(-1).claimed, [[0, 0]]);
});

test("one edge can claim two boxes at once", () => {
  // Boxes (0,0) and (1,0) share h1,0. Draw everything else around both.
  let s = createGame(3);
  s = play(s, [
    { type: "h", r: 0, c: 0 }, { type: "v", r: 0, c: 0 }, { type: "v", r: 0, c: 1 },
    { type: "v", r: 1, c: 0 }, { type: "v", r: 1, c: 1 }, { type: "h", r: 2, c: 0 },
  ]);
  assert.equal(boxSides(s, 0, 0), 3);
  assert.equal(boxSides(s, 1, 0), 3);
  const claimer = s.turn;
  s = play(s, [{ type: "h", r: 1, c: 0 }]);
  assert.equal(s.moves.at(-1).claimed.length, 2);
  assert.equal(scores(s)[claimer], 2);
  assert.equal(s.turn, claimer, "double claim still just keeps the turn");
});

test("full game: win detection on 3x3", () => {
  // Random playout must terminate with all 9 boxes claimed, odd total => no draw.
  let s = createGame(3);
  let seed = 42;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  while (!s.over) {
    const moves = legalMoves(s);
    s = applyMove(s, moves[Math.floor(rand() * moves.length)]);
  }
  const [a, b] = scores(s);
  assert.equal(a + b, 9);
  assert.equal(s.winner, a > b ? 0 : 1);
  assert.equal(legalMoves(s).length, 0);
  assert.equal(applyMove(s, { type: "h", r: 0, c: 0 }), null);
});

test("odd boards always produce a winner (draw branch kept for even sizes)", () => {
  // 3x3 / 5x5 / 7x7 have an odd box count, so a finished game cannot draw.
  // The engine still computes "draw" for equal scores if an even size is added.
  for (const size of SIZES) assert.equal((size * size) % 2, 1);
  const fake = { ...createGame(3), boxes: [[0, 1, 0], [1, 0, 1], [0, 1, -1]] };
  assert.deepEqual(scores(fake), [4, 4]);
  assert.equal(boxesLeft(fake), 1);
});

test("undo replays exactly, including extra turns and claims", () => {
  let s = createGame(3);
  const seq = [
    { type: "h", r: 0, c: 0 }, { type: "v", r: 0, c: 0 },
    { type: "v", r: 0, c: 1 }, { type: "h", r: 1, c: 0 }, // P1 claims, extra turn
    { type: "h", r: 0, c: 1 }, // P1 again
  ];
  s = play(s, seq);
  assert.equal(s.turn, 0);
  s = undo(s);
  assert.equal(s.turn, 1);
  assert.deepEqual(scores(s), [0, 1]);
  s = undo(s); // undo the claim
  assert.deepEqual(scores(s), [0, 0]);
  assert.equal(s.boxes[0][0], -1);
  assert.equal(s.turn, 1);
  s = undo(undo(undo(s)));
  assert.equal(s.moves.length, 0);
  assert.equal(undo(s), s, "undo on empty game is a no-op");
});

test("applyMove is immutable", () => {
  const s0 = createGame(5);
  const s1 = applyMove(s0, { type: "h", r: 2, c: 2 });
  assert.equal(s0.h[2][2], false);
  assert.equal(s0.moves.length, 0);
  assert.equal(s1.h[2][2], true);
});

test("serialize/deserialize round-trip; corrupt data rejected", () => {
  let s = createGame(5);
  s = play(s, [
    { type: "h", r: 0, c: 0 }, { type: "v", r: 0, c: 0 },
    { type: "v", r: 0, c: 1 }, { type: "h", r: 1, c: 0 },
  ]);
  const restored = deserialize(serialize(s));
  assert.deepEqual(restored.boxes, s.boxes);
  assert.equal(restored.turn, s.turn);
  assert.equal(restored.moves.length, 4);
  assert.equal(deserialize(null), null);
  assert.equal(deserialize({ size: 4, moves: [] }), null);
  assert.equal(deserialize({ size: 3, moves: [{ type: "h", r: 9, c: 0 }] }), null);
  assert.equal(deserialize({ size: 3, moves: [{ type: "h", r: 0, c: 0 }, { type: "h", r: 0, c: 0 }] }), null);
});

test("random playouts terminate correctly on all sizes", () => {
  for (const size of SIZES) {
    for (let game = 0; game < 10; game++) {
      let s = createGame(size);
      let seed = size * 1000 + game * 77 + 1;
      const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
      let guard = 0;
      while (!s.over && guard++ < 500) {
        const moves = legalMoves(s);
        assert.ok(moves.length > 0);
        s = applyMove(s, moves[Math.floor(rand() * moves.length)]);
      }
      assert.ok(s.over);
      const [a, b] = scores(s);
      assert.equal(a + b, size * size);
      assert.equal(s.winner, a === b ? "draw" : a > b ? 0 : 1);
      assert.equal(s.moves.length, 2 * size * (size + 1));
    }
  }
});
