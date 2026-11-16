// Kerf · A dowel's round side, and any part's end grain, worked the way a person at a bench works them.
'use strict';
/* First principles. Nothing about a dowel stops an edge tool: it is held in a V-block or a vise, and a chisel chops a notch in its side, a rasp, a file or a knife takes a
   flat off it or a chamfer round its end, a plane or a spokeshave takes a shaving along it, a drill goes across it for a pin, a coping saw cuts a shape through it, and an
   ink line is snapped along it as along a log. Nor does end grain stop a plane: the end of a board, or the top of a part stood up, is trimmed with it a shaving at a time,
   and a spokeshave chamfers the edges of an end. What these tools do on a board's flat faces they do here on the flat they are set to on a dowel's side: the tangent
   plane where it is pointed at, square to one of the dowel's own four sides (±y, ±z).
   roundSide: pointed at on a dowel's round side, that face, like flatFace's. A dowel with nothing on it yet (plainDowel) is turned about its own length as the tool goes in
   (squareUp): it looks the same, and the side it is worked on is then square under the pointer. One with work on it keeps its frame and the nearest side is taken. */
const RSV = V3(0, 0, 0), RSQ = new THREE.Quaternion(), SHAVELEN = 15;      // SHAVELEN: how far along a dowel a spokeshave's stroke goes
const plainDowel = p => p.st.kind !== 'box' && !p.cuts.length && !p.nails.length && !Object.keys(p.art).length && !p.marks.some(m => m.along) && p.holes.every(h => h.ax === 0 && Math.hypot(h.p[1], h.p[2]) < 1e-3);
function roundSide(p, pk) {
  if (p.st.kind === 'box' || !pk || !pk.face) return null; const n = pk.face.normal; if (Math.abs(n.x) > 0.7) return null;                 // on its end: a flat face like any other
  const ax = Math.abs(n.y) >= Math.abs(n.z) ? 1 : 2, sg = n.getComponent(ax) > 0 ? 1 : -1, l = p.mesh.worldToLocal(RSV.copy(pk.point)).toArray();
  return { ax, sg, s: sg * half(p)[ax], l, round: true };
}
function squareUp(p, pk) {                                   // a plain dowel turned about its length so its +y looks out where it is pointed at. Gives what the pointer is now on
  const n = pk.face.normal, a = Math.atan2(n.z, n.y); if (Math.abs(a) > 1e-4) { p.mesh.quaternion.multiply(RSQ.setFromAxisAngle(AXV[0], a)); touch(p); }
  return { point: pk.point, object: pk.object, face: { normal: V3(0, 1, 0) } };
}
function toolFace(p, pk, go) {                               // the face a chisel or a fret saw is set on: a flat face, or the flat laid to a dowel's side. go: the tool is going in, so a plain dowel is turned to it
  const f = flatFace(p, pk); if (p.st.kind === 'box' || (f && (f.ax === 0 || Math.abs(Math.abs(f.s) - half(p)[f.ax]) > 0.02))) return f;      // an end, or the floor of a notch already chopped: as on a board
  const r = roundSide(p, pk); return r ? (go && plainDowel(p) ? roundSide(p, squareUp(p, pk)) : r) : f;
}
/* Which way a stroke on an end runs: along the end's longer side that lies level, the way a plane is pushed across the top of a part stood up. In the part's own frame. */
function endWay(p) { const y = RSV.set(0, 1, 0).applyQuaternion(p.mesh.quaternion).y, z = V3(0, 0, 1).applyQuaternion(p.mesh.quaternion).y; return Math.abs(y) < Math.abs(z) - 0.1 || (Math.abs(Math.abs(y) - Math.abs(z)) <= 0.1 && p.hy > p.hz) ? AXV[1] : AXV[2]; }
const sideAt = (p, f) => cm2(p.hx - Math.abs(f.l[0])) + ' cm from the end' + (Math.abs(f.l[3 - f.ax]) < 0.05 ? ' · on the middle' : ' · ' + mm2(Math.abs(f.l[3 - f.ax])) + ' mm off the middle');   // where on a dowel's side

/* A flat taken off a round surface where it is pointed at: a rasp, a file or a knife a stroke's length (len), a plane the whole length, a spokeshave a hand's width. It is cut
   square to the line from the round's middle to the point, d below the surface there, so passes at the same place go deeper and passes round it bring it toward a smaller
   round. Where on a part a round surface is: a dowel's side, or a side shaded as round (a dowel's piece, a rounded corner), with the middle it is round about. */
function roundAt(p, pk) {
  if (!pk || !pk.face || Math.abs(pk.face.normal.x) > 0.5) return null; if (p.st.kind !== 'box') return [0, 0];      // a dowel's side, the flats already on it as well: they are worked down toward a smaller round
  if (p.skin) { const i = p.mesh.geometry.userData.poly, q = i && pk.faceIndex != null && p.skin[i[pk.faceIndex]], sm = q && q.pl.sm; return sm && sm.ax === 0 ? [sm.c[0], sm.c[1]] : null; }
  return p.st.kind !== 'box' ? [0, 0] : null;
}
function facetAt(p, pk, len, sole) {                         // the flat a stroke here would take off: { c (the point, in the part's frame), n (out, square to the length), x0, x1 }, or null.
  const C = roundAt(p, pk); if (!C) return null; const l = p.mesh.worldToLocal(RSV.copy(pk.point)).toArray(); let dy = l[1] - C[0], dz = l[2] - C[1], rho = Math.hypot(dy, dz); if (rho < 0.05) return null;   // sole: a plane, whose sole lies on the top of a dowel lying down wherever across it the pointer is
  if (sole) { const u = RSV.set(0, 1, 0).applyQuaternion(RSQ.copy(p.mesh.quaternion).invert()), h = Math.hypot(u.y, u.z); if (h > 0.7) { const ny = u.y / h, nz = u.z / h; rho = dy * ny + dz * nz; dy = ny * rho; dz = nz * rho; } }
  const all = len >= p.hx * 2, x0 = all ? -p.ext - 1 : l[0] - len / 2, x1 = all ? p.ext + 1 : l[0] + len / 2;
  return { c: l, n: [0, dy / rho, dz / rho], C, rho, x0, x1, all };
}
function facetCut(p, F, d, rough) {                          // take the flat off, leaving the surface as rough as given. It runs out at its ends, as a stroke does, not in a step. Returns the part as it now is
  const n = F.n, k = n[1] * F.C[0] + n[2] * F.C[1] + F.rho - d, g = d / Math.min(2, (F.x1 - F.x0) / 3), xr = F.x1 - d / g, xl = F.x0 + d / g;
  const cut = { K: F.all ? [[0, -n[1], -n[2], -k]] : [[0, -n[1], -n[2], -k], [g, -n[1], -n[2], g * xr - k], [-g, -n[1], -n[2], -g * xl - k]], lo: [F.x0, -p.hy - 1, -p.hz - 1], hi: [F.x1, p.hy + 1, p.hz + 1] };
  const w = p.mesh.localToWorld(V3(F.c[0], F.c[1], F.c[2])); dust(w.x, w.y + 0.2, w.z, 3, 1.5, 9, 0);
  const q = addCut(p, cut); if (q) { q.rough = rough != null ? rough : q.rough; applyLook(q); } scratch(); return q;
}
function showFacet(p, F) {                                   // the line along which the flat will be taken, drawn on the wood
  if (outLine.parent !== p.mesh) p.mesh.add(outLine); const g = outLine.geometry.attributes.position, y = F.c[1] + F.n[1] * 0.012, z = F.c[2] + F.n[2] * 0.012;
  g.setXYZ(0, Math.max(F.x0, -p.hx), y, z); g.setXYZ(1, Math.min(F.x1, p.hx), y, z); g.needsUpdate = true; outLine.geometry.setDrawRange(0, 2); outLine.visible = true;
}

/* A plane on end grain: each full pass takes its shaving off the length, at the end it is on. A spokeshave there chamfers the edge of the end nearest the pointer. */
function planeEnd(p, f, t) {
  if (p.L - t.cut < 1) { if (toastT <= 0) toast('Any shorter and there is nothing left to hold.'); return; }
  const was = SB.sel === p, q = remake(p, { L: p.L - t.cut, c: [-f.sg * t.cut / 2, 0, 0], shave: h => h.ax === 0 && h.sg === f.sg ? t.cut : 0, keepA: (ax, sg) => !(ax === 0 && sg === f.sg) });
  if (!q) return null; q.rough = Math.min(p.rough, t.leaves); applyLook(q); removePiece(p); if (was) SB.sel = q; scratch(); sbRefresh(); return q;
}
const endEdge = (p, pk) => nearCrease(p, p.mesh.worldToLocal(RSV.copy(pk.point)).toArray());

/* An ink line snapped along a dowel, at the angle round it where it is pointed at: z holds that angle. Drawn as a thin strip lying on the round. */
function roundLine(p, k) {
  const g = new THREE.PlaneGeometry(p.L, k.w).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, graphite), r = p.st.r + 0.012;
  m.rotation.x = k.z; m.position.set(0, r * Math.cos(k.z), r * Math.sin(k.z)); m.renderOrder = 2; return m;
}
const NOFENCE = 'A gauge runs its fence along a straight edge, and a dowel has none: snap an ink line along it instead.';      // the one thing here a dowel truly cannot take
const roundAngle = (p, pt) => { const l = p.mesh.worldToLocal(RSV.copy(pt)); return Math.round(Math.atan2(l.z, l.y) / (Math.PI / 36)) * Math.PI / 36; };      // to 5°
