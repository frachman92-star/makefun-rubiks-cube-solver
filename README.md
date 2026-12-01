[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/frachman92-star/makefun-rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/frachman92-star/makefun-rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

# Rubik's Cube solver

A solver for make.fun's `rubiks-cube-solver-01-run-20261129` bounty: one program
answers 10 scrambled 3x3x3 cubes in a single run, with a move string per cube
that solves it as short as the search can make it.

## How it works

The search engine is the kit's own two-phase 1.0.0 (Herbert Kociemba's
two-phase algorithm as cubejs implements it), vendored unchanged in `cube.mjs`
and `twophase.mjs` under its MIT licence (see `NOTICE`). The driver in
`main.ts`, written for this entry, beats the baseline by searching longer
instead of stopping at the first solution:

1. **Guaranteed solution.** The baseline's first solution of at most 22 moves,
   so no instance is ever left unanswered.
2. **Shortening search.** A fixed node budget per cube looks for a strictly
   shorter solution. The search counts nodes, never the wall clock, so two
   runs write the same bytes.
3. **Rotations.** The two-phase split depends on which faces are U and D, so
   the best of the 24 whole-cube rotations (`rot.mjs`) gets the same shortening
   search; its moves are mapped back and verified by simulation on the
   original cube.
4. **Inverse cube.** A solution for the inverse cube, inverted, solves the
   cube with the same length, and two-phase can be shorter on the inverse.
   Also verified by simulation before use.

Every candidate solution is verified by simulation before it is written out.

## Results on the practice set

| | Baseline (two-phase 1.0.0) | This entry |
|---|---|---|
| Score | 564,967 | **703,962** |
| Lengths | 21, 22, 22, 22, 22, 22, 22, 22, 22, 21 | 16, 18, 18, 20, 17, 19, 20, 19, 20, 20 |

Two cubes (i001, i005) reach their optimal lengths (16 and 17 moves). Runtime
is about 23 seconds for the whole set on one CPU, inside the 60-second wall.

## Run it

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22 runs `main.ts` directly (no TypeScript-only syntax, no install step).
It reads `/input/<id>/cube.txt` and writes `/output/<id>/solution.txt`.

## Licence

MIT. The two-phase engine is the kit's baseline under its own MIT licence;
see `NOTICE` for its copyright lines.
