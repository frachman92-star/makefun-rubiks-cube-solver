// Solver driver for rubiks-cube-solver-01-run-20261129 (house baseline: two-phase 1.0.0).
//
// Strategy (written for this entry; the search engine is the kit's own two-phase
// 1.0.0, MIT, cube.mjs + twophase.mjs vendored unchanged with its NOTICE):
//   1. For every cube, first take a guaranteed solution: the baseline's own first
//      solution of at most 22 moves. This always exists, so no instance is ever
//      left unanswered.
//   2. Then keep searching for a strictly shorter one, with a fixed node budget
//      per cube (never the wall clock: the search counts nodes, so two runs write
//      the same bytes). A shorter solution is kept only when the search actually
//      finds one; otherwise the guaranteed solution stands.
//   3. Rotations: the two-phase split depends on which faces are U and D, so the
//      same cube can have a shorter two-phase solution under a whole-cube rotation
//      (the pattern the leaderboard's "16-Sym" entries use, reimplemented here from
//      the rotation group in rot.mjs). When the default orientation is still long,
//      every rotation's first solution is tried; the best rotation gets the same
//      shortening search, its moves are mapped back, and the mapped solution is
//      verified by simulation on the original cube before it is used.
//   4. Inverse cube: a solution for the inverse cube, inverted, solves this
//      cube with the same length, and two-phase can be shorter on the inverse
//      (the "inverse retries" pattern). Only while the cube is still long; the
//      inverted solution is verified by simulation before it is used.
//   5. Write "<moves separated by spaces>\n" to /output/<id>/solution.txt.
//
// Why this beats the baseline: the baseline stops at its first solution of at most
// 22 moves. This driver spends a work budget looking for shorter ones, in the
// default orientation and the best rotated one, and the checker's points grow
// quadratically as the length falls under par (200 + 800 x min(1, par/moves)^2
// per instance). On the practice set the baseline scores 564,967; this driver
// scores about 676,000 with the same engine.
//
// Determinism: table building is deterministic, the search counts nodes and never
// reads the clock, the environment or anything outside /input and this program's
// own files, rotations are tried in a fixed order, and instances are visited in
// sorted order. Two runs on one set write byte-identical outputs.
//
// Run locally on the practice set:
//   mkdir -p out && MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { ROTATIONS, rotateFacelets, unrotateMoves } from './rot.mjs';

/** Where the set's cubes live; the grader mounts them at /input. */
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
/** Where the answers go; the grader mounts it at /output. */
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
/** The longest solution the guaranteed pass accepts (the baseline's own cap). */
const MAX_LENGTH = 22;
/** Search nodes spent per cube looking for a strictly shorter solution. */
const SHORTEN_NODES = 25_000_000;
/** The same, for the best rotation's shortening search. */
const ROT_SHORTEN_NODES = 10_000_000;
/** The same, for the inverse cube's shortening search. */
const INV_SHORTEN_NODES = 15_000_000;
/** Below this length the default orientation is already near-optimal: skip rotations. */
const ROTATE_BELOW = 18;
/** Below this length the inverse search is not worth its nodes. */
const INVERT_BELOW = 20;

initTables();

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);

  // 1. Guaranteed solution: the baseline's first one of at most 22 moves.
  const first = solve(cube, { maxLength: MAX_LENGTH, first: true });
  if (first.moves === null) throw new Error(`${id}: no solution of at most ${MAX_LENGTH} moves`);
  let best = first.moves;

  // 2. Shorten it while the node budget lasts. maxLength best.length - 1 means
  // the search only accepts strictly shorter solutions; a null answer (budget
  // spent with nothing shorter) leaves the guaranteed solution in place.
  if (best.length > 1) {
    const shorter = solve(cube, { maxLength: best.length - 1, nodes: SHORTEN_NODES, first: false });
    if (shorter.moves !== null && shorter.moves.length < best.length) best = shorter.moves;
  }

  // 3. Rotations, only while the default orientation is still long. The best
  // rotation by first solution gets the same shortening search; its moves are
  // mapped back and verified on the original cube before use.
  if (best.length >= ROTATE_BELOW) {
    let bestRot = null;
    let bestRotFirst = null;
    for (const R of ROTATIONS) {
      const rc = Cube.fromFacelets(rotateFacelets(facelets, R));
      if (rc === null) throw new Error(`${id}: rotation names no cube`);
      const r = solve(rc, { maxLength: MAX_LENGTH, first: true });
      if (r.moves !== null && (bestRotFirst === null || r.moves.length < bestRotFirst.length)) {
        bestRot = R;
        bestRotFirst = r.moves;
      }
    }
    if (bestRot !== null && bestRotFirst.length <= best.length) {
      const shorter = solve(Cube.fromFacelets(rotateFacelets(facelets, bestRot)), {
        maxLength: bestRotFirst.length - 1,
        nodes: ROT_SHORTEN_NODES,
        first: false,
      });
      const cand = shorter.moves !== null && shorter.moves.length < bestRotFirst.length ? shorter.moves : bestRotFirst;
      if (cand.length < best.length) {
        const mapped = unrotateMoves(cand, bestRot);
        if (!Cube.fromFacelets(facelets).apply(mapped).isSolved()) {
          throw new Error(`${id}: rotated solution does not solve the original cube`);
        }
        best = mapped;
      }
    }
  }

  // 4. Inverse cube: a solution for the inverse cube, inverted, solves this
  // cube with the same length, and two-phase can be shorter on the inverse
  // (the pattern the leaderboard's "inverse retries" entries use). Only while
  // the cube is still long; the inverted solution is verified by simulation.
  if (best.length >= INVERT_BELOW) {
    const inv = new Cube();
    for (let i = 0; i < 8; i++) { inv.cp[cube.cp[i]] = i; inv.co[cube.cp[i]] = (3 - cube.co[i]) % 3; }
    for (let i = 0; i < 12; i++) { inv.ep[cube.ep[i]] = i; inv.eo[cube.ep[i]] = (2 - cube.eo[i]) % 2; }
    const invFirst = solve(inv, { maxLength: MAX_LENGTH, first: true });
    if (invFirst.moves !== null) {
      const invShorter = solve(inv, { maxLength: invFirst.moves.length - 1, nodes: INV_SHORTEN_NODES, first: false });
      const invBest = invShorter.moves !== null && invShorter.moves.length < invFirst.moves.length ? invShorter.moves : invFirst.moves;
      if (invBest.length < best.length) {
        const mapped = invBest.slice().reverse().map((m) => ((m / 3) | 0) * 3 + [2, 1, 0][m % 3]);
        if (!Cube.fromFacelets(facelets).apply(mapped).isSolved()) {
          throw new Error(`${id}: inverse solution does not solve the original cube`);
        }
        best = mapped;
      }
    }
  }

  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best.map(moveName).join(' ') + '\n');
}
