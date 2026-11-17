// Kerf · What a wire saw, a coping saw or a mawashibiki needs before it can cut: the face up, air under the line, and the bow able to reach round an edge.
'use strict';
/* First principles. The blade of a frame saw is held at both ends, one above the board and one below it, and the frame joins them round the outside: the blade stands
   upright through the wood and passes out below it, and the frame goes round the nearest edge of the board. So, before a shape can be sawn:
   · the face it is marked on looks up (the blade goes straight down through the board);
   · there is air under every part of the line (the board hangs over the edge of the bench, or lies across two others with the line between them): the blade comes out
     below, and the frame's lower arm runs under the board out to an edge;
   · the wood is no thicker than the blade can pass through with a stroke to spare (FRETDEPTH);
   · every part of the line is within the frame's reach of an edge that itself hangs over nothing (FRETREACH, how deep the frame is, less a little).
   The mawashibiki has no frame: it needs only the face up and the air below. A piece that comes away over the edge of the bench is caught by the other hand (caught). */
const FRETDEPTH = { coping: 5, gangsi: 3, mawashi: 8 };      // how thick a piece the blade passes through with a stroke to spare: a coping saw's 16 cm blade, a wire saw's short one, a mawashibiki's long taper
const FRETREACH = { coping: 12, gangsi: 8.5, mawashi: Infinity }, BENCH = [115, 42], FCLEAR = 8;      // the bench top, to its edges from the middle; how much air the blade wants below the board
function airBelow(p, f, u, v) {                              // nothing under the board at this point of its face, for as far down as the blade goes
  const [iu, iv] = UV[f.ax], l = [0, 0, 0]; l[f.ax] = -f.s; l[iu] = u; l[iv] = v; const W = p.mesh.localToWorld(V3(l[0], l[1], l[2]));
  if (Math.abs(W.x) < BENCH[0] && Math.abs(W.z) < BENCH[1] && W.y < FCLEAR) return false;
  for (const q of SB.pieces) { if (q === p || q.grp === p.grp) continue; const b = q.box; if (W.x > b.min.x - 0.2 && W.x < b.max.x + 0.2 && W.z > b.min.z - 0.2 && W.z < b.max.z + 0.2 && b.max.y <= W.y + 0.05 && b.max.y > W.y - FCLEAR) return false; }
  return true;
}
function fretEdge(f, u, v, reach) {                          // the nearest edge the frame can go round from this point: [axis, sign, distance], or null
  const p = f.p, h = half(p), [iu, iv] = UV[f.ax]; let best = null;
  for (const [i, c] of [[iu, u], [iv, v]]) for (const sg of [1, -1]) { const d = h[i] - sg * c; if (d < 0 || d > reach || (best && d >= best[2])) continue; let clear = true;
    for (let k = 0.5; k <= d && clear; k += 1) clear = airBelow(p, f, i === iu ? u + sg * k : u, i === iv ? v + sg * k : v);              // the frame's lower arm runs under the board out to this edge
    if (clear) best = [i, sg, d]; }
  return best;
}
function fretSamples(f) {                                    // points along the line, a centimetre apart
  const P = f.show, out = [], n = P.length + (f.out.closed ? 0 : -1);
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t < L; t += 1) out.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); }
  if (!f.out.closed && P.length) out.push(P[P.length - 1]); return out;
}
function fretCheck(f, t) {                                   // why this shape cannot be sawn as the board lies now, or null
  const p = f.p, n = V3(0, 0, 0).copy(AXV[f.ax]).multiplyScalar(f.sg).applyQuaternion(p.mesh.quaternion); if (n.y < 0.97) return 'Lay the board with this face up: the blade goes straight down through it.';
  const reach = FRETREACH[t.m] == null ? Infinity : FRETREACH[t.m], h = half(p), [iu, iv] = UV[f.ax], T = h[f.ax] * 2, deep = FRETDEPTH[t.id] || Infinity;
  if (T > deep + 1e-3) return 'The blade has to pass right through and still have a stroke: it saws wood up to ' + cmS(deep) + ' cm thick, and this is ' + cmS(T) + ' cm through. Turn it so a thinner face is up, or saw it with a saw.';
  for (const [u, v] of fretSamples(f)) { if (Math.abs(u) > h[iu] || Math.abs(v) > h[iv]) continue;                                   // a line run in from outside the part is in the air already
    if (!airBelow(p, f, u, v)) return 'The blade comes out below the board: slide it so the line hangs over the edge of the bench, or lay it across two pieces with the line between them.';
    if (reach < Infinity && !fretEdge(f, u, v, reach)) return 'The frame reaches only ' + cm2(reach) + ' cm in from an edge that hangs over nothing, and the line goes further in. Hang it further over, bring the shape nearer an edge, or use the mawashibiki, which has no frame.'; }
  return null;
}
/* The saw in the cut: the blade upright through the board at the point being sawn, its middle at the middle of the board's thickness, moving up and down with the stroke;
   the frame turned toward the edge it goes round. Model: the blade along z through the origin, the frame out along +y. */
function fretHold(name, f, at, bob, rate) {
  const p = f.p, [iu, iv] = UV[f.ax], l = [0, 0, 0]; l[iu] = at[0]; l[iv] = at[1]; const mid = p.mesh.localToWorld(V3(l[0], l[1], l[2])), [X, Y, Z] = SV;
  Z.copy(AXV[f.ax]).multiplyScalar(f.sg).applyQuaternion(p.mesh.quaternion); const e = FRETREACH[name] < Infinity ? fretEdge(f, at[0], at[1], FRETREACH[name]) : null;
  if (e) Y.copy(AXV[e[0]]).multiplyScalar(e[1]).applyQuaternion(p.mesh.quaternion); else Y.set(Math.sin(cam.caz), 0, Math.cos(cam.caz));
  Y.addScaledVector(Z, -Y.dot(Z)).normalize(); X.crossVectors(Y, Z); l[f.ax] = f.s; const top = p.mesh.localToWorld(V3(l[0], l[1], l[2]));
  toolPose(name, mid.addScaledVector(Z, bob), SQ.setFromRotationMatrix(M4.makeBasis(X, Y, Z)), rate, top, Z);
}
