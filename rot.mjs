// Whole-cube rotations as facelet permutations (written for this entry).
//
// A rotation is a 3x3 signed permutation matrix with determinant +1. Each facelet
// has a 3D position and an outward normal (axes: x right, y up, z front); rotating
// both gives where that facelet moves. The rotated cube's colours are then renamed
// so the centres read U, R, F, D, L, B again, which is what Cube.fromFacelets
// needs: the colour that is now on the U centre is renamed U, and so on.
//
// Solving the renamed cube and mapping each move back through the inverse
// rotation solves the original cube: a move on the renamed face f is a move on
// the original face R^-1(f), with the same power. Every mapped solution is
// verified by simulation on the original cube before it is used.

const FACES = 'URFDLB';

function faceletCoord(face, r, c) {
  switch (face) {
    case 'U': return { p: [c - 1, 1, r - 1], n: [0, 1, 0] };
    case 'D': return { p: [c - 1, -1, 1 - r], n: [0, -1, 0] };
    case 'F': return { p: [c - 1, 1 - r, 1], n: [0, 0, 1] };
    case 'B': return { p: [1 - c, 1 - r, -1], n: [0, 0, -1] };
    case 'R': return { p: [1, 1 - r, 1 - c], n: [1, 0, 0] };
    case 'L': return { p: [-1, 1 - r, c - 1], n: [-1, 0, 0] };
  }
}

const COORDS = [];
for (let f = 0; f < 6; f++) for (let i = 0; i < 9; i++) COORDS.push(faceletCoord(FACES[f], (i / 3) | 0, i % 3));
const key = (p, n) => p.join(',') + '|' + n.join(',');
const byKey = new Map(COORDS.map((c, i) => [key(c.p, c.n), i]));

const mul = (M, v) => [0, 1, 2].map((i) => M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]);
const matMul = (A, B) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));

function rotMatrix(axis, dir) {
  const [a, b] = axis === 'x' ? [1, 2] : axis === 'y' ? [2, 0] : [0, 1];
  const M = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  M[a][a] = 0; M[b][b] = 0; M[a][b] = -dir; M[b][a] = dir;
  return M;
}

/** The 24 rotations of the cube, identity first. */
export const ROTATIONS = (() => {
  const rots = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]];
  const gens = [rotMatrix('x', 1), rotMatrix('y', 1)];
  const seen = new Set(rots.map((m) => JSON.stringify(m)));
  const q = [...rots];
  while (q.length) {
    const m = q.shift();
    for (const g of gens) {
      const nm = matMul(g, m);
      const k = JSON.stringify(nm);
      if (!seen.has(k)) { seen.add(k); rots.push(nm); q.push(nm); }
    }
  }
  return rots;
})();

const AXIS = { U: [0, 1, 0], D: [0, -1, 0], F: [0, 0, 1], B: [0, 0, -1], R: [1, 0, 0], L: [-1, 0, 0] };
function faceOf(v) {
  for (const [f, a] of Object.entries(AXIS)) if (a[0] === v[0] && a[1] === v[1] && a[2] === v[2]) return f;
  throw new Error('no face for ' + v);
}

/** The facelet string of the cube rotated by R, colours renamed to standard centres. */
export function rotateFacelets(s, R) {
  const out = new Array(54);
  COORDS.forEach((c, i) => { out[byKey.get(key(mul(R, c.p), mul(R, c.n)))] = s[i]; });
  const rename = {};
  for (const f of FACES) rename[f] = faceOf(mul(R, AXIS[f]));
  return out.map((ch) => rename[ch]).join('');
}

/** Map moves solved on the rotated cube back to moves on the original cube. */
export function unrotateMoves(moves, R) {
  const Ri = [[R[0][0], R[1][0], R[2][0]], [R[0][1], R[1][1], R[2][1]], [R[0][2], R[1][2], R[2][2]]];
  return moves.map((m) => {
    const origFace = faceOf(mul(Ri, AXIS[FACES[(m / 3) | 0]]));
    return FACES.indexOf(origFace) * 3 + (m % 3);
  });
}
