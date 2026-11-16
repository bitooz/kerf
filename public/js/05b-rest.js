// Kerf · What holds a part up: where its weight is, what it lies on, and what becomes of it when that is not enough.
'use strict';
/* A piece comes to rest lying on faces: its own that look down, on faces of other parts that look up, or on the bench.
   It stays if the middle of its weight is over what it lies on. If not, it goes the way its weight hangs until it is off, and drops.
   It keeps the way it was turned: a board that would tip over an edge and end up leaning comes down flat beside it instead.
   A piece that lies on nothing flat goes down whichever way lets it lower, if any does: one that can go nowhere (a peg in its hole) is held. */
function weightOf(p) {                                       // how much wood, and where the middle of it is, in the part's own frame. Kept until the part is cut again
  if (p.cm) return p.cm; let V = 0; const c = [0, 0, 0];
  for (const cell of partCells(p)) { const o = [0, 0, 0]; let n = 0; for (const f of cell.f) for (const v of f.v) { o[0] += v[0]; o[1] += v[1]; o[2] += v[2]; n++; } if (!n) continue; o[0] /= n; o[1] /= n; o[2] /= n;
    for (const f of cell.f) { const v = f.v, a = v[0]; for (let i = 1; i < v.length - 1; i++) { const b = v[i], d = v[i + 1], ax = a[0] - o[0], ay = a[1] - o[1], az = a[2] - o[2], bx2 = b[0] - o[0], by = b[1] - o[1], bz = b[2] - o[2], dx = d[0] - o[0], dy = d[1] - o[1], dz = d[2] - o[2];
      const vol = Math.abs(ax * (by * dz - bz * dy) - ay * (bx2 * dz - bz * dx) + az * (bx2 * dy - by * dx)) / 6; V += vol; c[0] += vol * (o[0] + a[0] + b[0] + d[0]) / 4; c[1] += vol * (o[1] + a[1] + b[1] + d[1]) / 4; c[2] += vol * (o[2] + a[2] + b[2] + d[2]) / 4; } } }
  return p.cm = { v: V, c: V > 1e-9 ? [c[0] / V, c[1] / V, c[2] / V] : [0, 0, 0] };
}
function roomFaces(p) {                                      // the faces of a part as they stand in the room, each with the box it fills and how far it looks up (ny)
  const m = p.mesh.matrixWorld.elements, out = [];
  for (const q of partSkin(p)) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], v = q.v.map(a => { const w = [m[0] * a[0] + m[4] * a[1] + m[8] * a[2] + m[12], m[1] * a[0] + m[5] * a[1] + m[9] * a[2] + m[13], m[2] * a[0] + m[6] * a[1] + m[10] * a[2] + m[14]]; for (let i = 0; i < 3; i++) { if (w[i] < lo[i]) lo[i] = w[i]; if (w[i] > hi[i]) hi[i] = w[i]; } return w; });
    out.push({ v, lo, hi, ny: m[1] * q.n[0] + m[5] * q.n[1] + m[9] * q.n[2] }); }
  return out;
}
function clip2(S, C) {                                       // what of S lies inside the convex outline C, both seen from above as [x, z]. S may be an outline, a line of two points, or one point
  let area = 0; for (let i = 0; i < C.length; i++) { const a = C[i], b = C[(i + 1) % C.length]; area += a[0] * b[1] - b[0] * a[1]; } const sgn = area >= 0 ? 1 : -1; let out = S;
  for (let i = 0; i < C.length && out.length; i++) { const a = C[i], b = C[(i + 1) % C.length], ex = b[0] - a[0], ez = b[1] - a[1], side = p => sgn * (ex * (p[1] - a[1]) - ez * (p[0] - a[0])), nx = [];
    for (let k = 0; k < out.length; k++) { const p = out[k], q = out[(k + 1) % out.length], sp = side(p), sq = side(q); if (sp >= -1e-6) nx.push(p); if ((sp > 1e-6 && sq < -1e-6) || (sp < -1e-6 && sq > 1e-6)) { const t = sp / (sp - sq); nx.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }
    out = nx; }
  return out;
}
const REST = 0.02;                                           // faces within 0.2 mm of each other's height are lying on each other
function restOn(ps) {                                        // where a piece is held: P, the places it is borne up at; Q, the places a face lies on top of it. As [x, z]
  const gs = new Set(ps.map(p => p.grp)), b = gbox(ps).clone(), P = [], Q = [], flat = f => f.v.map(a => [a[0], a[2]]);
  const others = SB.pieces.filter(q => !gs.has(q.grp) && q.box.max.y > b.min.y - 0.1 && q.box.min.y < b.max.y + 0.1 && q.box.max.x > b.min.x - 0.1 && q.box.min.x < b.max.x + 0.1 && q.box.max.z > b.min.z - 0.1 && q.box.min.z < b.max.z + 0.1);
  const theirs = []; for (const q of others) for (const f of roomFaces(q)) theirs.push(f); const over = (f, g) => f.lo[0] < g.hi[0] + REST && f.hi[0] > g.lo[0] - REST && f.lo[2] < g.hi[2] + REST && f.hi[2] > g.lo[2] - REST;
  for (const p of ps) for (const f of roomFaces(p)) {
    if (f.ny < -0.999) { for (const g of theirs) { if (!over(f, g)) continue;                                  // a face of mine that looks down
        if (g.ny > 0.999) { if (Math.abs(g.lo[1] - f.lo[1]) < REST) for (const c of clip2(flat(f), flat(g))) P.push(c); }                                   // on a face that looks up
        else if (g.ny > -0.999 && Math.abs(g.hi[1] - f.lo[1]) < REST) { const top = g.v.filter(a => a[1] > g.hi[1] - REST / 2).map(a => [a[0], a[2]]); for (const c of clip2(top, flat(f))) P.push(c); } } }   // or on the top edge or corner of something that slopes: a dowel's back
    else if (f.ny > 0.999) { for (const g of theirs) if (g.ny < -0.999 && over(f, g) && Math.abs(g.lo[1] - f.lo[1]) < REST) for (const c of clip2(flat(f), flat(g))) Q.push(c); }     // a face of mine that looks up, with a face lying on it
    else { const low = f.v.filter(a => a[1] < f.lo[1] + REST / 2).map(a => [a[0], a[2]]), high = f.v.filter(a => a[1] > f.hi[1] - REST / 2).map(a => [a[0], a[2]]);       // a sloping face of mine: its bottom edge may stand on a face, its top edge be held under one (a peg in its hole has both)
      for (const g of theirs) { if (!over(f, g)) continue; if (g.ny > 0.999 && Math.abs(f.lo[1] - g.lo[1]) < REST) for (const c of clip2(low, flat(g))) P.push(c); if (g.ny < -0.999 && Math.abs(f.hi[1] - g.lo[1]) < REST) for (const c of clip2(high, flat(g))) Q.push(c); } } }
  return { P, Q };
}
function downhill(ps) {                                      // a piece that lies on nothing flat: an edge on the flank of a dowel, a mitre on a mitre. If a little way to one side would let it down lower it goes that way; a peg in its hole can go nowhere and stays
  const keep = ps.map(q => q.mesh.position.clone()), back = () => ps.forEach((q, i) => { q.mesh.position.copy(keep[i]); touch(q); }), y0 = gbox(ps).min.y; let best = 0.02, dir = null;
  for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283185307, ux = Math.cos(a), uz = Math.sin(a); if (sweep(ps, ux * 0.3, 0, uz * 0.3) > 0.5) { fall(ps); const drop = y0 - gbox(ps).min.y; if (drop > best) { best = drop; dir = [ux, uz]; } } back(); }
  return dir;
}
function unsteady(ps) {                                      // null if the piece will stay where it lies; if not, the way it goes, as [x, z]
  if (gbox(ps).min.y < 0.012) return null;                   // on the bench
  const r = restOn(ps), P = r.P, Q = r.Q; if (!P.length) return downhill(ps); let V = 0, cx = 0, cz = 0;
  for (const p of ps) { const w = weightOf(p), c = p.mesh.localToWorld(V3(w.c[0], w.c[1], w.c[2])); V += w.v; cx += c.x * w.v; cz += c.z * w.v; } if (V < 1e-9) return null; cx /= V; cz /= V;
  let worst = 0.05, dir = null;                              // half a millimetre past the edge of what bears it, and it goes
  for (let k = 0; k < 64; k++) { const a = k / 64 * 6.283185307, ux = Math.cos(a), uz = Math.sin(a); let mp = -Infinity, mq = Infinity; for (const p of P) mp = Math.max(mp, ux * p[0] + uz * p[1]); for (const q of Q) mq = Math.min(mq, ux * q[0] + uz * q[1]);
    if (mp > mq + 1e-6) continue;                            // something lies on it further back along this line: that end cannot rise, so it cannot tip this way (a tenon in its mortise)
    const out = ux * cx + uz * cz - mp; if (out > worst) { worst = out; dir = [ux, uz]; } }
  return dir;
}
function slipOff(ps, u) {                                    // it goes the way its weight hangs until it is off what it lay on, and drops. Says whether it moved
  const b = gbox(ps), reach = Math.abs(u[0]) * (b.max.x - b.min.x) + Math.abs(u[1]) * (b.max.z - b.min.z) + 1, y0 = b.min.y; let went = 0;
  while (went < reach) { const c = gbox(ps).getCenter(V3(0, 0, 0)); if (Math.abs(c.x + u[0] * 0.5) > 118 || Math.abs(c.z + u[1] * 0.5) > 46) break;      // not off the bench
    const f = sweep(ps, u[0] * 0.5, 0, u[1] * 0.5); went += 0.5 * f; if (f < 0.02) break;                      // something stands in its way: it stays as it is
    fall(ps); if (gbox(ps).min.y < y0 - 0.02) return true; if (f < 1) break; }
  return went > 0.01;
}
/* A piece on the bench stands only if the middle of its weight is over what it stands on: a dowel turned up on its edge, or a board stood on a corner, has one point or a
   line under it and lies down. It goes down on the side nearest the bench (the turn that brings one of its own faces flat, smallest first), and lands. A piece that leans on
   another part, or stands with its weight over its feet (an A-frame), is left as it is. */
function hull2(pts) { const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
  for (const p of P) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 1e-9) lo.pop(); lo.push(p); } for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (hi.length > 1 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 1e-9) hi.pop(); hi.push(p); }
  lo.pop(); hi.pop(); return lo.concat(hi); }
function standsOn(ps) {                                      // is the weight over the outline of what touches the bench?
  const y0 = gbox(ps).min.y, feet = []; for (const p of ps) for (const f of roomFaces(p)) for (const v of f.v) if (v[1] < y0 + 0.03) feet.push([v[0], v[2]]);
  const H = hull2(feet); if (H.length < 3) return false; let V = 0, cx = 0, cz = 0; for (const p of ps) { const w = weightOf(p), c = p.mesh.localToWorld(V3(w.c[0], w.c[1], w.c[2])); V += w.v; cx += c.x * w.v; cz += c.z * w.v; } if (V < 1e-9) return true; cx /= V; cz /= V;
  for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length]; if ((b[0] - a[0]) * (cz - a[1]) - (b[1] - a[1]) * (cx - a[0]) < -0.05) return false; } return true;
}
const LQ = new THREE.Quaternion();
function layDown(ps) {                                       // says whether it was laid down
  if (ps.some(p => p.float) || gbox(ps).min.y > 0.012) return false; const b = gbox(ps).clone().expandByScalar(0.05); if (SB.pieces.some(r => !ps.includes(r) && r.box.intersectsBox(b))) return false;
  let big = ps[0]; for (const p of ps) if (weightOf(p).v > weightOf(big).v) big = p;
  let best = null, ang = Infinity; for (let i = 0; i < 3; i++) for (const sg of [1, -1]) { const a = V3(0, 0, 0).copy(AXV[i]).multiplyScalar(sg).applyQuaternion(big.mesh.quaternion), t = Math.acos(clamp(-a.y, -1, 1)); if (t < ang) { ang = t; best = a; } }   // the face of the biggest part that is nearest to looking down
  if (!best || ang < 0.01 || standsOn(ps)) return false;                                                                         // square to the bench already, or standing on its feet
  LQ.setFromUnitVectors(best, V3(0, -1, 0)); const c = gbox(ps).getCenter(V3(0, 0, 0)), keep = ps.map(p => [p.mesh.position.clone(), p.mesh.quaternion.clone()]);
  for (const p of ps) { p.mesh.position.sub(c).applyQuaternion(LQ).add(c); p.mesh.quaternion.premultiply(LQ); touch(p); }
  const y = gbox(ps).min.y; if (y < 0) moveGroup(ps, 0, -y, 0); if (hits(ps)) { ps.forEach((p, i) => { p.mesh.position.copy(keep[i][0]); p.mesh.quaternion.copy(keep[i][1]); touch(p); }); return false; }
  return true;
}
/* A piece with the middle of its weight out past the edge of the bench would fall to the floor. The other hand catches it, as it does an offcut coming away from the saw,
   and sets it down on the bench just inside the edge. */
function caught(ps) {
  if (ps.some(p => p.float)) return false; let V = 0, cx = 0, cz = 0; for (const p of ps) { const w = weightOf(p), c = p.mesh.localToWorld(V3(w.c[0], w.c[1], w.c[2])); V += w.v; cx += c.x * w.v; cz += c.z * w.v; } if (V < 1e-9) return false; cx /= V; cz /= V;
  if (Math.abs(cx) <= BENCH[0] && Math.abs(cz) <= BENCH[1]) return false;
  const dx = clamp(cx, -BENCH[0] + 2, BENCH[0] - 2) - cx, dz = clamp(cz, -BENCH[1] + 2, BENCH[1] - 2) - cz; moveGroup(ps, dx, 0, dz); let up = 0; while (hits(ps) && up < 60) { moveGroup(ps, 0, 1, 0); up++; }
  if (toastT <= 0) toast('Caught as it came away over the edge, and set down on the bench.'); return true;
}
function comeToRest(ps) {                                    // let one piece down, and off anything that does not bear its weight. Says whether it slipped
  caught(ps); fall(ps); if (layDown(ps)) fall(ps); let slipped = false; for (let i = 0; i < 6; i++) { const u = unsteady(ps); if (!u || !slipOff(ps, u)) break; slipped = true; } return slipped;
}
