// Kerf · Solid wood: cells, cuts, the mesh they make, and whether two parts collide.
'use strict';
/* ---------- solid wood. A part that has been chiselled, pierced or carved is kept as a set of convex cells: the stock, less every cut made in it.
   The cells give the mesh, and they are what stops one part passing through another, so a tenon goes into a mortise and nowhere else. */
const KE = 1e-5, KT = 1e-4;
const kdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], kcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mkPlane = (n, d, sm) => { const l = Math.hypot(n[0], n[1], n[2]); return { n: [n[0] / l, n[1] / l, n[2] / l], d: d / l, sm: sm || null }; };   // n·x = d. sm: the centre line of a curve this plane is a facet of
function mkCell(f) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const q of f) for (const v of q.v) for (let i = 0; i < 3; i++) { if (v[i] < lo[i]) lo[i] = v[i]; if (v[i] > hi[i]) hi[i] = v[i]; } return { f, lo, hi }; }
function polyArea(v) { let x = 0, y = 0, z = 0; for (let i = 1; i < v.length - 1; i++) { const a = v[0], b = v[i], c = v[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; x += uy * wz - uz * wy; y += uz * wx - ux * wz; z += ux * wy - uy * wx; } return Math.hypot(x, y, z) / 2; }
function clipPoly(v, n, d, cap) {                            // a convex polygon in two: the part where n·x <= d, and the rest. Points on the plane go to both
  const vi = [], vo = [], m = v.length; let pa = v[m - 1], sa = kdot(n, pa) - d;
  for (let i = 0; i < m; i++) { const b = v[i], sb = kdot(n, b) - d;
    if ((sa < -KE && sb > KE) || (sa > KE && sb < -KE)) { const t = sa / (sa - sb), q = [pa[0] + (b[0] - pa[0]) * t, pa[1] + (b[1] - pa[1]) * t, pa[2] + (b[2] - pa[2]) * t]; vi.push(q); vo.push(q); if (cap) cap.push(q); }
    if (sb <= KE) vi.push(b); if (sb >= -KE) vo.push(b); if (cap && Math.abs(sb) <= KE) cap.push(b); pa = b; sa = sb; }
  return [vi.length >= 3 && polyArea(vi) > 1e-9 ? vi : null, vo.length >= 3 && polyArea(vo) > 1e-9 ? vo : null];
}
function splitCell(c, pl) {                                  // a cell in two along a plane: [the part behind it, the part in front]
  const n = pl.n, d = pl.d; let mn = Infinity, mx = -Infinity;
  for (const f of c.f) for (const v of f.v) { const s = kdot(n, v) - d; if (s < mn) mn = s; if (s > mx) mx = s; }
  if (mx <= KT) return [c, null]; if (mn >= -KT) return [null, c];
  const fi = [], fo = [], cap = [];
  for (const f of c.f) { const r = clipPoly(f.v, n, d, cap); if (r[0]) fi.push({ pl: f.pl, s: f.s, v: r[0] }); if (r[1]) fo.push({ pl: f.pl, s: f.s, v: r[1] }); }
  const pts = []; for (const q of cap) if (!pts.some(p => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 3e-6)) pts.push(q);
  if (pts.length < 3) return mx > -mn ? [null, c] : [c, null];
  const ce = [0, 0, 0]; for (const p of pts) { ce[0] += p[0] / pts.length; ce[1] += p[1] / pts.length; ce[2] += p[2] / pts.length; }
  const u = kcross(n, Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]), w = kcross(n, u), ang = p => Math.atan2((p[0] - ce[0]) * w[0] + (p[1] - ce[1]) * w[1] + (p[2] - ce[2]) * w[2], (p[0] - ce[0]) * u[0] + (p[1] - ce[1]) * u[1] + (p[2] - ce[2]) * u[2]);
  const ring = pts.map(p => [ang(p), p]).sort((a, b) => a[0] - b[0]).map(a => a[1]); if (polyArea(ring) < 1e-9) return mx > -mn ? [null, c] : [c, null];
  const base = pl.twin || pl, sg = pl.twin ? -1 : 1; fi.push({ pl: base, s: sg, v: ring }); fo.push({ pl: base, s: -sg, v: ring.slice().reverse() }); return [mkCell(fi), mkCell(fo)];
}
function cutCells(cells, K, keep) {                          // take the convex shape K out of the wood, or (keep) throw away everything but what lies inside it
  const out = [];
  for (const c of cells) {
    if (K.lo && (c.lo[0] > K.hi[0] - KT || c.hi[0] < K.lo[0] + KT || c.lo[1] > K.hi[1] - KT || c.hi[1] < K.lo[1] + KT || c.lo[2] > K.hi[2] - KT || c.hi[2] < K.lo[2] + KT)) { if (!keep) out.push(c); continue; }
    let rest = c; for (const pl of K.pl) { rest = splitCell(rest, pl)[0]; if (!rest) break; }      // first: does K reach into this cell at all? A cell it misses is left in one piece
    if (!rest) { if (!keep) out.push(c); continue; } if (keep) { out.push(rest); continue; }
    rest = c; for (const pl of K.pl) { const r = splitCell(rest, pl); if (r[1]) out.push(r[1]); rest = r[0]; if (!rest) break; }
  }
  return out;
}
function cellOf(planes) {                                    // the convex shape that a set of planes encloses
  const B = 1e4, P = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(n => mkPlane(n, B)), c = k => k ? B : -B, q = (a, b, cc, d) => [a, b, cc, d].map(i => [c(i & 1), c(i & 2), c(i & 4)]);
  let cell = mkCell([{ pl: P[0], s: 1, v: q(1, 3, 7, 5) }, { pl: P[1], s: 1, v: q(0, 4, 6, 2) }, { pl: P[2], s: 1, v: q(2, 6, 7, 3) }, { pl: P[3], s: 1, v: q(0, 1, 5, 4) }, { pl: P[4], s: 1, v: q(4, 5, 7, 6) }, { pl: P[5], s: 1, v: q(0, 2, 3, 1) }]);
  for (const pl of planes) { cell = splitCell(cell, pl)[0]; if (!cell) return null; } return cell;
}
/* a cut is a flat outline pushed straight through the wood along one of the part's own axes (ax), from a0 to a1; or, for a rasp, a handful of planes.
   An outline that is not convex is taken apart into pieces that are. */
const UV = [[1, 2], [2, 0], [0, 1]];
function convexParts(pts) {                                  // ear clipping, then triangles that can be joined without making a dent are joined
  const n = pts.length, cr = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
  let convex = true; for (let i = 0; i < n; i++) if (cr(i, (i + 1) % n, (i + 2) % n) < -1e-9) { convex = false; break; }
  if (convex) return [pts.map((_, i) => i)];
  const idx = pts.map((_, i) => i), tris = []; let guard = 0;
  while (idx.length > 3 && guard++ < 10000) { let done = false;
    for (let i = 0; i < idx.length; i++) { const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length]; if (cr(a, b, c) <= 1e-12) continue;
      let ear = true; for (const k of idx) { if (k === a || k === b || k === c) continue; if (cr(a, b, k) >= -1e-12 && cr(b, c, k) >= -1e-12 && cr(c, a, k) >= -1e-12) { ear = false; break; } }
      if (ear) { tris.push([a, b, c]); idx.splice(i, 1); done = true; break; } }
    if (!done) idx.splice(0, 1); }
  if (idx.length === 3) tris.push(idx.slice());
  const polys = tris.filter(t => cr(t[0], t[1], t[2]) > 1e-10); let merged = true;
  while (merged) { merged = false;
    outer: for (let i = 0; i < polys.length; i++) for (let j = i + 1; j < polys.length; j++) { const A = polys[i], B = polys[j];
      for (let a = 0; a < A.length; a++) { const a1 = A[a], a2 = A[(a + 1) % A.length], b = B.indexOf(a2); if (b < 0 || B[(b + 1) % B.length] !== a1) continue;
        const M = []; for (let k = 1; k < A.length; k++) M.push(A[(a + k) % A.length]); for (let k = 1; k < B.length; k++) M.push(B[(b + k) % B.length]);
        let ok = true; for (let k = 0; k < M.length; k++) if (cr(M[k], M[(k + 1) % M.length], M[(k + 2) % M.length]) < -1e-9) { ok = false; break; }
        if (ok) { polys[i] = M; polys.splice(j, 1); merged = true; break outer; } } } }
  return polys;
}
function cutShapes(cut) {                                    // the convex shapes a cut is made of, each a list of planes facing outward
  if (cut.K) return [{ pl: cut.K.map(k => { const pl = mkPlane(k, k[3], k.length > 4 ? { ax: k[4], c: [k[5], k[6]] } : null); if (cut.sh) pl.sh = cut.sh; return pl; }), lo: cut.lo || null, hi: cut.hi || null }];   // sh: the inside of a slot, in shadow
  const [iu, iv] = UV[cut.ax], P = cut.pts, n = P.length, arc = i => { for (const a of cut.arcs || []) if (a[0] <= a[1] ? i >= a[0] && i < a[1] : i >= a[0] || i < a[1]) return a; return null; }, out = [];
  const ends = [mkPlane(cut.ax === 0 ? [1, 0, 0] : cut.ax === 1 ? [0, 1, 0] : [0, 0, 1], cut.a1), mkPlane(cut.ax === 0 ? [-1, 0, 0] : cut.ax === 1 ? [0, -1, 0] : [0, 0, -1], -cut.a0)], side = new Map(), line = [];
  const onLine = (n, d) => { const l = Math.hypot(n[0], n[1], n[2]); for (const q of line) if (Math.abs(q.n[0] * n[0] + q.n[1] * n[1] + q.n[2] * n[2] - l) < 1e-8 * l && Math.abs(q.d - d / l) < KT) return q; return null; };      /* edges of different pieces that lie on one straight line (a row of teeth along a strip) are one plane too, to a hair: else the strip and its teeth are not seen to hold together */
  for (const poly of convexParts(P)) { const pl = [], lo = [0, 0, 0], hi = [0, 0, 0]; lo[cut.ax] = cut.a0; hi[cut.ax] = cut.a1; lo[iu] = lo[iv] = Infinity; hi[iu] = hi[iv] = -Infinity;
    for (let k = 0; k < poly.length; k++) { const i = poly[k], j = poly[(k + 1) % poly.length], a = P[i], b = P[j]; lo[iu] = Math.min(lo[iu], a[0]); hi[iu] = Math.max(hi[iu], a[0]); lo[iv] = Math.min(lo[iv], a[1]); hi[iv] = Math.max(hi[iv], a[1]);
      const key = Math.min(i, j) + '.' + Math.max(i, j); let s = side.get(key);                     // a line shared by two pieces is one plane, so that the two faces it makes can be told to be the same
      if (!s) { const nn = [0, 0, 0]; nn[iu] = b[1] - a[1]; nn[iv] = -(b[0] - a[0]); const pt = [0, 0, 0]; pt[iu] = a[0]; pt[iv] = a[1]; const ar = j === (i + 1) % n ? arc(i) : null, d0 = kdot(nn, pt);
        const same = ar ? null : onLine(nn, d0), back = ar || same ? null : onLine(nn.map(x => -x), -d0);
        if (same || back) { s = { pl: same || back, i, tw: !!back }; side.set(key, s); pl.push(back ? { n: back.n.map(x => -x), d: -back.d, sm: null, twin: back } : same); }
        else { s = { pl: mkPlane(nn, d0, ar ? { ax: cut.ax, c: [ar[2], ar[3]] } : null), i }; side.set(key, s); pl.push(s.pl); if (!ar) line.push(s.pl); } }
      else pl.push(s.tw ? s.pl : { n: s.pl.n.map(x => -x), d: -s.pl.d, sm: null, twin: s.pl }); }
    pl.push(ends[0], ends[1]); out.push({ pl, lo, hi }); }
  const sh = cut.sh || 0.86; ends[0].sh = ends[1].sh = sh; for (const s of side.values()) s.pl.sh = sh; return out;
}
function applyCut(cells, cut) { const sh = cutShapes(cut); if (!cut.keep) { for (const K of sh) cells = cutCells(cells, K, false); return cells; } let out = []; for (const K of sh) out = out.concat(cutCells(cells, K, true)); return out; }
function subPoly(q, g, ng, out) {                            // what is left of the flat polygon q when g, lying in the same plane, is taken away. ng is the way g faces
  const m = g.length, E = []; let inside = q;
  for (let i = 0; i < m && inside; i++) { const a = g[i], b = g[(i + 1) % m], e = kcross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], ng), l = Math.hypot(e[0], e[1], e[2]); if (l < 1e-9) continue; e[0] /= l; e[1] /= l; e[2] /= l; const d = kdot(e, a); E.push([e, d]); inside = clipPoly(inside, e, d)[0]; }
  if (!inside) { out.push(q); return; }
  let rest = q; for (const [e, d] of E) { const r = clipPoly(rest, e, d); if (r[1]) out.push(r[1]); rest = r[0]; if (!rest) break; }
}
function skin(cells) {                                       // the outside of a set of cells: every face, less wherever another cell lies against it
  const by = new Map(), out = [];
  for (const c of cells) for (const f of c.f) { let g = by.get(f.pl); if (!g) by.set(f.pl, g = [[], []]); g[f.s > 0 ? 0 : 1].push(f); }
  for (const [pl, g] of by) for (let side = 0; side < 2; side++) { const mine = g[side], other = g[1 - side], s = side ? -1 : 1, ng = [pl.n[0] * -s, pl.n[1] * -s, pl.n[2] * -s];
    for (const f of mine) { let pcs = [f.v];
      if (other.length) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const v of f.v) for (let i = 0; i < 3; i++) { if (v[i] < lo[i]) lo[i] = v[i]; if (v[i] > hi[i]) hi[i] = v[i]; }
        for (const o of other) { let far = false; for (let i = 0; i < 3 && !far; i++) { let a = Infinity, b = -Infinity; for (const v of o.v) { if (v[i] < a) a = v[i]; if (v[i] > b) b = v[i]; } if (a > hi[i] - KE || b < lo[i] + KE) far = true; } if (far) continue;
          const next = []; for (const q of pcs) subPoly(q, o.v, ng, next); pcs = next; if (!pcs.length) break; } }
      for (const v of pcs) out.push({ pl, s, v, n: [pl.n[0] * s, pl.n[1] * s, pl.n[2] * s] }); } }
  return out;
}
function weld(polys) {                                       // where the corner of one face lands part-way along the edge of another, the edge is given that corner too, so no light shows through the seam
  const G = 2, grid = new Map(), key = (x, y, z) => x + ',' + y + ',' + z, uniq = new Map(), q = v => Math.round(v[0] * 2e4) + ',' + Math.round(v[1] * 2e4) + ',' + Math.round(v[2] * 2e4);
  for (const p of polys) for (const v of p.v) { const k = q(v); if (uniq.has(k)) continue; uniq.set(k, v); const g = key(Math.floor(v[0] / G), Math.floor(v[1] / G), Math.floor(v[2] / G)); let l = grid.get(g); if (!l) grid.set(g, l = []); l.push(v); }
  for (const p of polys) { const v = p.v, m = v.length, nv = []; let added = false;
    for (let i = 0; i < m; i++) { const a = v[i], b = v[(i + 1) % m]; nv.push(a); const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L2 = dx * dx + dy * dy + dz * dz; if (L2 < 1e-10) continue; const on = [];
      for (let gx = Math.floor((Math.min(a[0], b[0]) - 1e-3) / G); gx <= Math.floor((Math.max(a[0], b[0]) + 1e-3) / G); gx++) for (let gy = Math.floor((Math.min(a[1], b[1]) - 1e-3) / G); gy <= Math.floor((Math.max(a[1], b[1]) + 1e-3) / G); gy++) for (let gz = Math.floor((Math.min(a[2], b[2]) - 1e-3) / G); gz <= Math.floor((Math.max(a[2], b[2]) + 1e-3) / G); gz++) {
        const l = grid.get(key(gx, gy, gz)); if (!l) continue;
        for (const c of l) { const t = ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy + (c[2] - a[2]) * dz) / L2; if (t < 1e-4 || t > 1 - 1e-4) continue; const ex = a[0] + dx * t - c[0], ey = a[1] + dy * t - c[1], ez = a[2] + dz * t - c[2]; if (ex * ex + ey * ey + ez * ez < 4e-9 && (c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2 + (c[2] - a[2]) ** 2 > 1e-8 && (c[0] - b[0]) ** 2 + (c[1] - b[1]) ** 2 + (c[2] - b[2]) ** 2 > 1e-8) on.push([t, c]); } }
      if (on.length) { on.sort((x, y) => x[0] - y[0]); let lt = -1; for (const o of on) if (o[0] - lt > 1e-6) { nv.push(o[1]); lt = o[0]; } added = true; } }
    if (added) { p.v = nv; p.fan = true; } }
  return polys;
}
function creases(polys) {                                    // the outward corners of a part: the edges a rasp or a knife can take off. seam: where two flats of one round surface meet, which is no corner; soft: one side of it is round
  const q = v => Math.round(v[0] * 2e3) + ',' + Math.round(v[1] * 2e3) + ',' + Math.round(v[2] * 2e3), seen = new Map(), out = [];
  for (const p of polys) { const v = p.v, m = v.length; for (let i = 0; i < m; i++) { const a = v[i], b = v[(i + 1) % m], ka = q(a), kb = q(b); if (ka === kb) continue; const k = ka < kb ? ka + '|' + kb : kb + '|' + ka, o = seen.get(k);
    if (!o) { seen.set(k, { p, a, b }); continue; } if (kdot(o.p.n, p.n) > 0.9995) continue;
    const e = [o.b[0] - o.a[0], o.b[1] - o.a[1], o.b[2] - o.a[2]], mo = kcross(e, o.p.n); if (kdot(mo, p.n) > 1e-6) { const s1 = o.p.pl.sm, s2 = p.pl.sm; out.push({ a: o.a, b: o.b, n1: o.p.n, n2: p.n, seam: !!(s1 && s2 && s1.ax === s2.ax && Math.abs(s1.c[0] - s2.c[0]) < 1e-6 && Math.abs(s1.c[1] - s2.c[1]) < 1e-6), soft: !!(s1 || s2) }); } } }
  return out;
}
function meshArrays(polys, U) {                              // triangles, with the grain laid on as it is on a plain board. U: hx, hy, off and how far the part's middle has moved (oy, oz)
  const G = [{ pos: [], nor: [], uv: [], col: [], poly: [] }, { pos: [], nor: [], uv: [], col: [], poly: [] }];
  polys.forEach((p, pi) => { const n = p.n, end = Math.abs(n[0]) > 0.75, g = G[end ? 0 : 1], sm = p.pl.sm, face = Math.abs(n[1]) >= Math.abs(n[2]), sh = p.pl.sh || 1;
    const put = v => { g.pos.push(v[0], v[1], v[2]); g.col.push(sh, sh, sh);
      if (sm) { const r = [v[0], v[1], v[2]], [iu, iv] = UV[sm.ax]; r[sm.ax] = 0; r[iu] -= sm.c[0]; r[iv] -= sm.c[1]; const l = Math.hypot(r[0], r[1], r[2]) || 1, k = (kdot(r, n) < 0 ? -1 : 1) / l; g.nor.push(r[0] * k, r[1] * k, r[2] * k); } else g.nor.push(n[0], n[1], n[2]);
      if (end) g.uv.push((v[2] + U.oz) / 12 + 0.5, (v[1] + U.hy + U.oy) / 12); else if (face) g.uv.push((v[0] + U.hx + U.off) / TEXLEN, (v[2] + U.oz) / TEXW + 0.5 + (n[1] > 0 ? 0 : 0.37)); else g.uv.push((v[0] + U.hx + U.off) / TEXLEN, (v[1] + U.hy + U.oy) / TEXW + (n[2] > 0 ? 0.2 : 0.7)); };
    const v = p.v, m = v.length;
    if (p.fan) { const c = [0, 0, 0]; for (const a of v) { c[0] += a[0] / m; c[1] += a[1] / m; c[2] += a[2] / m; } for (let i = 0; i < m; i++) { put(c); put(v[i]); put(v[(i + 1) % m]); g.poly.push(pi); } }
    else for (let i = 1; i < m - 1; i++) { put(v[0]); put(v[i]); put(v[i + 1]); g.poly.push(pi); } });
  return G;
}
function cellsBox(cells) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const c of cells) for (let i = 0; i < 3; i++) { if (c.lo[i] < lo[i]) lo[i] = c.lo[i]; if (c.hi[i] > hi[i]) hi[i] = c.hi[i]; } return { lo, hi }; }
const inCell = (c, x, e) => { for (const f of c.f) if (f.s * (kdot(f.pl.n, x) - f.pl.d) > e) return false; return true; };
/* do two sets of cells run into each other by more than eps? M carries a point of b into a's frame (a 4×4 matrix as three.js keeps it) */
function cellsHit(A, B, M, eps) {
  const tp = v => [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]], tn = n => [M[0] * n[0] + M[4] * n[1] + M[8] * n[2], M[1] * n[0] + M[5] * n[1] + M[9] * n[2], M[2] * n[0] + M[6] * n[1] + M[10] * n[2]];
  const ab = A.bx || (A.bx = cellsBox(A)), out = (c, lo, hi) => c.lo[0] > hi[0] - eps || c.hi[0] < lo[0] + eps || c.lo[1] > hi[1] - eps || c.hi[1] < lo[1] + eps || c.lo[2] > hi[2] - eps || c.hi[2] < lo[2] + eps;
  for (const b of B) { const bl = [Infinity, Infinity, Infinity], bh = [-Infinity, -Infinity, -Infinity];                    // the cell's own box, carried over: a quick first look, since a drilled board is hundreds of cells
    for (let k = 0; k < 8; k++) { const v = tp([k & 1 ? b.hi[0] : b.lo[0], k & 2 ? b.hi[1] : b.lo[1], k & 4 ? b.hi[2] : b.lo[2]]); for (let i = 0; i < 3; i++) { if (v[i] < bl[i]) bl[i] = v[i]; if (v[i] > bh[i]) bh[i] = v[i]; } }
    if (out(ab, bl, bh)) continue; let fb = null, lo, hi;
    for (const a of A) { if (out(a, bl, bh)) continue;
      if (!fb) { fb = b.f.map(f => { const v = f.v.map(tp), n = tn(f.pl.n); return { v, n: [n[0] * f.s, n[1] * f.s, n[2] * f.s], d: 0 }; }); lo = [Infinity, Infinity, Infinity]; hi = [-Infinity, -Infinity, -Infinity];
        for (const f of fb) { f.d = kdot(f.n, f.v[0]); for (const v of f.v) for (let i = 0; i < 3; i++) { if (v[i] < lo[i]) lo[i] = v[i]; if (v[i] > hi[i]) hi[i] = v[i]; } } }
      if (out(a, lo, hi)) continue;
      const fa = a.f.map(f => ({ v: f.v, n: [f.pl.n[0] * f.s, f.pl.n[1] * f.s, f.pl.n[2] * f.s], d: f.pl.d * f.s }));
      const cut = (F, P) => { for (const f of F) { let v = f.v; for (const p of P) { v = clipPoly(v, p.n, p.d - eps)[0]; if (!v) break; } if (v) return true; } return false; };
      if (cut(fa, fb) || cut(fb, fa)) return true; } }
  return false;
}

/* ---------- a board whose long corners can be rounded. er holds the radius at the corners (+y +z), (+y −z), (−y −z), (−y +z) */
function shapedGeo(len, w, t, off, skL, skR, er) {
  const hy = t / 2, hz = w / 2, P = [], sg = [[1, 1], [1, -1], [-1, -1], [-1, 1]], pos = [], nor = [], uv = [], side = [], endR = [], endL = [], tl = Math.tan(skL), tr = Math.tan(skR);
  for (let i = 0; i < 4; i++) { const r = er[i], a1 = -i * Math.PI / 2, a0 = a1 + Math.PI / 2, cy = sg[i][0] * (hy - r), cz = sg[i][1] * (hz - r), n = r > 0.01 ? 6 : 1;
    for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; P.push([cy + r * Math.cos(a), cz + r * Math.sin(a), Math.cos(a), Math.sin(a)]); } }
  const M = P.length, v = (x, y, z, nx, ny, nz, u, w2) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(u, w2); return pos.length / 3 - 1; };
  for (const q of P) { const y = q[0] + hy, z = q[1], vv = Math.abs(q[2]) > Math.abs(q[3]) ? z / TEXW + 0.5 + (q[2] > 0 ? 0 : 0.37) : y / TEXW + (q[3] > 0 ? 0.2 : 0.7); v(tl * z, y, z, 0, q[2], q[3], off / TEXLEN, vv); v(len + tr * z, y, z, 0, q[2], q[3], (len + off) / TEXLEN, vv); }
  for (let j = 0; j < M; j++) { const k = (j + 1) % M; if (Math.hypot(P[j][0] - P[k][0], P[j][1] - P[k][1]) < 1e-5) continue; side.push(2 * j, 2 * j + 1, 2 * k, 2 * j + 1, 2 * k + 1, 2 * k); }
  const cR = v(len, hy, 0, 1, 0, 0, 0.5, hy / 12), cL = v(0, hy, 0, -1, 0, 0, 0.5, hy / 12), rR = [], rL = [];
  for (const q of P) { const y = q[0] + hy, z = q[1]; rR.push(v(len + tr * z, y, z, 1, 0, 0, z / 12 + 0.5, y / 12)); rL.push(v(tl * z, y, z, -1, 0, 0, z / 12 + 0.5, y / 12)); }
  for (let j = 0; j < M; j++) { const k = (j + 1) % M; endR.push(cR, rR[k], rR[j]); endL.push(cL, rL[j], rL[k]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(endR.concat(endL, side)); g.addGroup(0, endR.length, 0); g.addGroup(endR.length, endL.length, 1); g.addGroup(endR.length + endL.length, side.length, 2); return g;
}
const timberGeo = (st, L, off, skL, skR, er) => { const g = st.kind !== 'box' ? roundGeo(L, st.r, off, skL, skR) : er.some(r => r > 0.01) ? shapedGeo(L, st.w, st.t, off, skL, skR, er) : boxGeo(L, st.w, st.t, off, skL, skR); g.translate(-L / 2, st.kind === 'box' ? -st.t / 2 : 0, 0); return g; };
/* ---------- a part as solid wood: its cells, its mesh, and whether it runs into another part */
const stocked = pls => { for (const pl of pls) pl.stock = true; return pls; };      // a face the timber had, not one a tool made: a pencil line drawn before a cut is not on the cut (05-parts.js)
function stockPlanes(p) {                                     // the faces of the timber a part was cut from: its two ends first, then its sides
  const tl = Math.tan(p.skL), tr = Math.tan(p.skR), ends = [mkPlane([1, 0, -tr], p.hx), mkPlane([-1, 0, tl], p.hx)];
  if (p.st.kind === 'box') return stocked(ends.concat([mkPlane([0, 1, 0], p.hy), mkPlane([0, -1, 0], p.hy), mkPlane([0, 0, 1], p.hz), mkPlane([0, 0, -1], p.hz)]));
  const n = p.st.r > 0.6 ? 24 : 16, d = p.st.r * Math.cos(Math.PI / n);                              // a dowel: a many-sided bar lying just inside the round one, corner up, so it enters any hole the round one would and stands as high
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.283185307; ends.push(mkPlane([0, Math.cos(a), Math.sin(a)], d, { ax: 0, c: [0, 0] })); } return stocked(ends);   // shaded as the round it stands for
}
function holeCut(h, half) {                                  // a drilled hole as a cut: a many-sided prism that is shaded as a round one
  const n = h.d < 1.5 ? 16 : 24, R = h.d / 2 / Math.cos(Math.PI / n), [iu, iv] = UV[h.ax], pts = [], s = h.sg * half[h.ax]; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.283185307; pts.push([h.p[iu] + R * Math.cos(a), h.p[iv] + R * Math.sin(a)]); }
  return { ax: h.ax, a0: h.sg > 0 ? (h.through ? -s - 1 : s - h.depth) : s - 1, a1: h.sg > 0 ? s + 1 : (h.through ? -s + 1 : s + h.depth), pts, arcs: [[0, n, h.p[iu], h.p[iv]]], sh: 0.5 };
}
const realHole = h => !h.live && h.depth > 0.04;
function eased(p, cells) {                                   // the long corners a rasp or a plane has rounded, taken off as six flats each
  const sg = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (let i = 0; i < 4; i++) { const r = p.er[i]; if (r <= 0.01) continue; const cy = sg[i][0] * (p.hy - r), cz = sg[i][1] * (p.hz - r), a1 = -i * Math.PI / 2, a0 = a1 + Math.PI / 2;
    for (let k = 0; k < 6; k++) { const a = a0 + (a1 - a0) * (k + 0.5) / 6, pl = mkPlane([0, Math.cos(a), Math.sin(a)], cy * Math.cos(a) + cz * Math.sin(a) + r, { ax: 0, c: [cy, cz] }), next = []; for (const c of cells) { const q = splitCell(c, pl)[0]; if (q) next.push(q); } cells = next; } }
  return cells;
}
function plainCells(p) {                                     // a part no edge tool has cut into, as solid wood: a board with whatever corners are rounded, or a dowel with the holes drilled in its ends
  const c0 = cellOf(stockPlanes(p)); let cells = c0 ? [c0] : []; if (p.st.kind === 'box') return eased(p, cells);
  const half = [p.hx, p.hy, p.hz]; for (const h of p.holes) if (realHole(h)) cells = applyCut(cells, holeCut(h, half)); return cells;
}
function build(p) {                                          // the mesh of a part. A plain board or dowel is made the quick way; anything cut into, or a drilled board, is made from its cells (a dowel sawn into down its end, or drilled across, too)
  p.cr = null; p.box1 = null; p.sk1 = null; p.sf = null; p.cm = null; const box = p.st.kind === 'box';
  if (!(p.cuts.length || p.holes.some(h => realHole(h) && (box || h.ax !== 0)))) { p.cells = null; p.skin = null; return timberGeo(p.st, p.L, p.off, p.skL, p.skR, p.er); }
  const n = p.cuts.length, ok = c => c && c.n <= n && (c.n === 0 || p.cuts[c.n - 1] === c.last), from = ok(p.cc) ? p.cc : ok(p.cp) ? p.cp : null; let cells;
  if (from) { cells = from.cells; p.spl = from.spl; } else { const pls = stockPlanes(p), c0 = cellOf(pls); for (const pl of pls) pl.st = 1; cells = c0 ? [c0] : []; p.spl = pls; }
  for (let i = from ? from.n : 0; i < n; i++) cells = applyCut(cells, p.cuts[i]); if (!from || from.n < n) { if (from) p.cp = from; p.cc = { n, cells, last: n ? p.cuts[n - 1] : null, spl: p.spl }; } 
  cells = eased(p, cells);
  const half = [p.hx, p.hy, p.hz]; for (const h of p.holes) if (realHole(h)) cells = applyCut(cells, holeCut(h, half)); p.cells = cells;                          // the solid shape is the shape that is seen: holes and rounded corners stop other parts, or let them by, as they look they should
  const polys = weld(skin(cells)), G = meshArrays(polys, { hx: p.hx, hy: p.hy, off: p.off, oy: p.uo[0], oz: p.uo[1] }), g = new THREE.BufferGeometry(), ne = G[0].pos.length / 3, nl = G[1].pos.length / 3; p.skin = polys;
  g.setAttribute('position', new THREE.Float32BufferAttribute(G[0].pos.concat(G[1].pos), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G[0].nor.concat(G[1].nor), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(G[0].uv.concat(G[1].uv), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(G[0].col.concat(G[1].col), 3));
  g.addGroup(0, ne, box ? 0 : 1); g.addGroup(ne, nl, box ? 2 : 0); g.userData.poly = G[0].poly.concat(G[1].poly); return g;
}
function shaded(p) { const v = !!p.skin; if (p.long.vertexColors !== v) { p.long.vertexColors = p.end.vertexColors = v; p.long.needsUpdate = p.end.needsUpdate = true; } }
function regeo(p) { p.mesh.geometry.dispose(); p.mesh.geometry = build(p); shaded(p); for (const m of p.marks) if (m.mesh.material !== graphite) { m.mesh.geometry = p.mesh.geometry; for (const c of m.mesh.children) c.geometry = p.mesh.geometry; } for (const h of p.holes) { if (h.mesh) h.mesh.visible = !p.skin ? h.depth > 0.04 : !!h.live; if (h.exit) h.exit.visible = !p.skin; } for (const k in p.art) fitLayer(p, p.art[k]); }
const partCells = p => p.cells || p.box1 || (p.box1 = plainCells(p));
const partSkin = p => p.skin || p.sk1 || (p.sk1 = weld(skin(partCells(p))));
const partCreases = p => p.cr || (p.cr = creases(partSkin(p)));
function shiftCut(k, c) {                                    // the same cut, described from a part whose middle has moved by c
  if (k.K) return { sh: k.sh, K: k.K.map(q => { const r = [q[0], q[1], q[2], q[3] - (q[0] * c[0] + q[1] * c[1] + q[2] * c[2])]; if (q.length > 4) r.push(q[4], q[5] - c[UV[q[4]][0]], q[6] - c[UV[q[4]][1]]); return r; }), lo: k.lo && k.lo.map((v, i) => v - c[i]), hi: k.hi && k.hi.map((v, i) => v - c[i]) };
  const [iu, iv] = UV[k.ax], o = { ax: k.ax, a0: k.a0 - c[k.ax], a1: k.a1 - c[k.ax], pts: k.pts.map(q => [q[0] - c[iu], q[1] - c[iv]]) }; if (k.keep) o.keep = 1; if (k.arcs) o.arcs = k.arcs.map(a => [a[0], a[1], a[2] - c[iu], a[3] - c[iv]]); return o;
}
function cutNear(k, h) {                                     // can this cut still reach wood in a part of half-size h? One that cannot is forgotten
  if (k.keep) return true; if (k.K) return !k.lo || [0, 1, 2].every(i => k.lo[i] < h[i] - KT && k.hi[i] > -h[i] + KT);
  const [iu, iv] = UV[k.ax]; if (k.a0 > h[k.ax] - KT || k.a1 < -h[k.ax] + KT) return false; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (const q of k.pts) { u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); v0 = Math.min(v0, q[1]); v1 = Math.max(v1, q[1]); }
  return u0 < h[iu] - KT && u1 > -h[iu] + KT && v0 < h[iv] - KT && v1 > -h[iv] + KT;
}
