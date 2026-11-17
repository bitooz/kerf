// Kerf · The calipers at work: brought to a part, the jaws close on it; in a hole, the small jaws open in it; on a board lying flat, the depth rod stands beside it.
'use strict';
/* As they are used (Katz-Moses, Calipers, youtu.be/T0JapTfUOVs: 0:40 the jaws on a tenon, 1:10 the rod stood on the bench beside the work, 1:20 the small jaws in a slot).
   The model is one piece of steel as it comes; here the sliding jaw, with its vernier, thumb wheel and depth rod, is cut loose from the beam so that it can slide.
   Model: the beam along +x from 0 to 24; the large jaws out along +z, their faces at x = 2 and x = 5 (so it is drawn open 3); the small jaws out along -z;
   the rod out of the far end of the beam by as much as the jaws are open. The scale is on the +y face. */
const CAL = { slide: null, open: 3, want: 3, cap: 15.5, pin: null, rod: [0.45, 0.1], box: new THREE.Object3D() };
whenModels(() => {
  const g = tools.caliper; if (!g) return; const steel = g.children.find(c => c.isMesh && c.material.name === 'steel'), ver = g.children.find(c => c.isMesh && c.material.name === 'decal_vernier'); if (!steel || !steel.geometry.index) return;
  const geo = steel.geometry, pos = geo.attributes.position, I = geo.index.array, n = pos.count, key = new Map(), id = new Int32Array(n);                // the islands of the mesh: points at the same place are one point
  for (let i = 0; i < n; i++) { const k = Math.round(pos.getX(i) * 200) + ',' + Math.round(pos.getY(i) * 200) + ',' + Math.round(pos.getZ(i) * 200); if (!key.has(k)) key.set(k, key.size); id[i] = key.get(k); }
  const par = Array.from({ length: key.size }, (_, i) => i), find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let i = 0; i < I.length; i += 3) { const a = find(id[I[i]]); par[find(id[I[i + 1]])] = a; par[find(id[I[i + 2]])] = a; }
  const span = new Map(); for (let i = 0; i < I.length; i++) { const r = find(id[I[i]]), x = pos.getX(I[i]); let s = span.get(r); if (!s) span.set(r, s = [x, x, 0, 0, 0]); s[0] = Math.min(s[0], x); s[1] = Math.max(s[1], x); s[2] += pos.getY(I[i]); s[3] += pos.getZ(I[i]); s[4]++; }
  const moves = r => { const s = span.get(r); return (s[0] >= 3.9 && s[1] <= 11.1) || s[1] > 24.5; }, stay = [], go = [];                                // what slides: all that lies wholly within the slider's length, and the rod
  for (let i = 0; i < I.length; i += 3) (moves(find(id[I[i]])) ? go : stay).push(I[i], I[i + 1], I[i + 2]);
  if (!go.length || !stay.length) return; for (const s of span.values()) if (s[1] > 24.5) CAL.rod = [s[2] / s[4], s[3] / s[4]];
  const slide = new THREE.Group(), gg = geo.clone(); gg.setIndex(go); geo.setIndex(stay); const m = new THREE.Mesh(gg, steel.material); m.castShadow = steel.castShadow; m.receiveShadow = true; slide.add(m); if (ver) slide.add(ver); g.add(slide); CAL.slide = slide;
});
const CX = V3(0, 0, 0), CY = V3(0, 0, 0), CZ = V3(0, 0, 0), CO = V3(0, 0, 0), CL = V3(0, 0, 0), CN = V3(0, 0, 0), CQ = new THREE.Quaternion(), CM = new THREE.Matrix4(), CW = V3(0, 0, 0);
const calMap = (g, x, y, z) => CW.copy(g.o).addScaledVector(g.X, x).addScaledVector(g.Y, y).addScaledVector(g.Z, z);   // a place on the model, in the part's own measure
/* A grip is the calipers put on a part: { p, r: what they read, what, X, Y, Z: the model's axes and o: its origin, all in the part's own measure, at: where the label points }.
   Put so that the place (mx, my, mz) on the model lies at c on the part. The scale is turned to face the viewer when either way round will do. */
function calPut(p, r, what, X, Z, mx, my, mz, c, turn) {
  const g = { p, r, what, X: X.clone(), Z: Z.clone(), Y: V3(0, 0, 0).crossVectors(Z, X), o: V3(0, 0, 0), at: c.clone() };
  if (turn && g.Y.dot(CL.copy(p.mesh.worldToLocal(CN.copy(camera.position))).sub(c)) < 0) { g.X.negate(); g.Y.negate(); }
  g.o.copy(c).addScaledVector(g.X, -mx).addScaledVector(g.Y, -my).addScaledVector(g.Z, -mz); return g;
}
function calFree(g, x0, x1, z0, z1) {                        // is that much of the calipers clear of the bench and of the other parts? (model x and z; it is thin in y)
  const p = g.p, b = CAL.box; for (const [x, z] of [[x0, z0], [x0, z1], [x1, z0], [x1, z1]]) if (p.mesh.localToWorld(calMap(g, x, 0.25, z)).y < -0.05) return false;
  b.position.copy(p.mesh.localToWorld(calMap(g, (x0 + x1) / 2, 0.25, (z0 + z1) / 2))); b.quaternion.copy(p.mesh.quaternion).multiply(CQ.setFromRotationMatrix(CM.makeBasis(g.X, g.Y, g.Z))); b.updateMatrixWorld();
  const box = { mesh: b, ext: (x1 - x0) / 2, hy: 0.2, hz: (z1 - z0) / 2 }; return !SB.pieces.some(q => q !== p && !q.gone && q.box.distanceToPoint(b.position) < 30 && obbHit(box, q, 0.02));
}
const calWood = (p, l) => inPart(p, p.mesh.localToWorld(CW.copy(l)));      // is there wood at that place in the part? (a part with an opening sawn in it has none there)
function calOut(p, n, u, lat, depth, c) {                    // the large jaws over the part from the side n looks from, closed across u. c: the middle of the part there, on the face
  if (lat > CAL.cap || lat < 0.1) return null; for (const s of [1, -1]) if (!calWood(p, CL.copy(c).addScaledVector(n, -Math.min(0.3, depth / 2)).addScaledVector(u, s * (lat / 2 - 0.06)))) return null;      // each jaw must have wood to close on
  const deep = depth >= 4.5, g = calPut(p, lat, '', u, CN.copy(n).negate(), 2 + lat / 2, 0.25, deep ? 0.78 : 5.2, CO.copy(c).addScaledVector(n, deep ? 0.03 : 0.03 - depth), true);
  g.at.copy(c); return calFree(g, 0, 2, 0.7, 5.2) && calFree(g, 2 + lat, 4 + lat, 0.7, 5.2) ? g : null;
}
function calRod(p, gf, gs, e, w) {                           // stood at the edge e of the face (gf, gs), the rod down beside the edge to whatever the part lies on: it reads how thick the part is there. w: where along the edge. The scale looks out from the edge
  const h = [p.hx, p.hy, p.hz], lat = gf === 1 ? 2 : 1, r = h[gf] * 2; if (p.st.kind !== 'box' || r > CAL.cap) return null;
  const c = V3(clamp(w, -p.hx + 0.4, p.hx - 0.4), 0, 0).setComponent(lat, e * (h[lat] + 0.07)).setComponent(gf, gs * h[gf] + 0.02), down = V3(0, 0, 0).setComponent(gf, -gs), out = V3(0, 0, 0).setComponent(lat, e);
  if (!calWood(p, CL.copy(c).addScaledVector(out, -0.4).addScaledVector(down, 0.1))) return null;                                                // the beam's end must have wood to stand on
  const g = calPut(p, r, gf === 1 ? 'thickness' : 'width', down, V3(0, 0, 0).crossVectors(down, out), 24, CAL.rod[0], CAL.rod[1], c, false); g.rodded = true; g.at.copy(c);
  return calFree(g, 24.05, 24 + r - 0.05, -0.1, 0.3) && calFree(g, 2, 12, 0.9, 5.2) ? g : null;
}
function calHole(p, l, f, fs) {                              // the hole the pointer is in or over, if it is in one
  const h = [p.hx, p.hy, p.hz]; for (const k of p.holes) { const a = k.ax, u = (a + 1) % 3, v = (a + 2) % 3, lp = [l.x, l.y, l.z];
    if (k.d <= CAL.cap && Math.hypot(k.p[u] - lp[u], k.p[v] - lp[v]) < k.d / 2 + 0.12 && k.sg * lp[a] > h[a] - (k.through ? h[a] * 2 : k.depth) - 0.15 && (f !== a || fs === k.sg || k.through)) return k; }
  return null;
}
function calGrip(p, pk) {                                    // what the calipers do where the pointer is: the best grip there is
  const l = p.mesh.worldToLocal(CL.copy(pk.point)).clone(), nl = pickN(pk).clone().applyQuaternion(CQ.copy(p.mesh.quaternion).invert()), h = [p.hx, p.hy, p.hz], box = p.st.kind === 'box';
  const f = [0, 1, 2].reduce((a, i) => Math.abs(nl.getComponent(i)) > Math.abs(nl.getComponent(a)) ? i : a, 0), fs = Math.sign(nl.getComponent(f)) || 1, A = i => V3(0, 0, 0).setComponent(i, 1);
  const k = calHole(p, l, f, fs); if (k) {                                                                                                                // a hole: the small jaws go into it and open
    const side = k.through ? Math.sign(p.mesh.worldToLocal(CZ.copy(camera.position)).getComponent(k.ax)) || k.sg : k.sg, n = A(k.ax).multiplyScalar(side), mouth = V3(k.p[0], k.p[1], k.p[2]).setComponent(k.ax, side * h[k.ax]), dip = k.through ? Math.min(2.15, h[k.ax] * 2) : Math.min(2.15, k.depth);      // a hole right through is entered from the side the viewer is on
    for (const ax of [0, 1, 2].filter(i => i !== k.ax).sort((a, b) => h[b] - h[a])) { const g = calPut(p, k.d, 'hole', A(ax), n, 1.9 + k.d / 2, 0.2, -2.9, CO.copy(mouth).addScaledVector(n, 0.03 - dip), true); g.at.copy(mouth); g.hole = k; if (calFree(g, 0, 24, -0.6, 0.8)) return g; } }
  const ends = l.x >= 0 ? [1, -1] : [-1, 1], name = i => i === 1 ? 'thickness' : 'width';
  if (!box) { const rad = f === 0 && Math.abs(nl.x) > 0.7 ? A(1) : V3(0, l.y, l.z).normalize(), u = V3(0, 0, 0).crossVectors(A(0), rad).normalize();                 // a dowel: across it at an end, the scale toward the side the pointer is on; or over it from that side
    for (const sg of ends) { const g = calOut(p, A(0).multiplyScalar(sg), u, p.hy * 2, p.L, V3(sg * p.hx, 0, 0)); if (g) { g.what = 'diameter'; return g; } }
    if (f !== 0 || Math.abs(nl.x) <= 0.7) { const g = calOut(p, rad, u, p.hy * 2, p.hy * 2, V3(clamp(l.x, -p.hx + 0.4, p.hx - 0.4), 0, 0).addScaledVector(rad, p.hy)); if (g) g.what = 'diameter'; return g; }
    return null; }
  if (f === 0) { const n = A(0).multiplyScalar(fs); if (fs > 0 ? p.skR : p.skL) return null; for (const u of [1, 2].sort((a, b) => h[a] - h[b])) { const g = calOut(p, n, A(u), h[u] * 2, p.L, V3(fs * p.hx, 0, 0)); if (g) { g.what = name(u); return g; } } return null; }      // on an end: across it, the narrower way first
  const u = 3 - f;                                                                                                                                       // on a face: across that face. First at an end of the part, lying flat with the scale to the viewer
  for (const sg of ends) { if (sg > 0 ? p.skR : p.skL) continue; const g = calOut(p, A(0).multiplyScalar(sg), A(u), h[u] * 2, p.L, V3(sg * p.hx, 0, 0)); if (g) { g.what = name(u); return g; } }      // not at an end sawn at an angle
  { const g = calOut(p, A(f).multiplyScalar(fs), A(u), h[u] * 2, h[f] * 2, V3(clamp(l.x, -p.hx + 0.4, p.hx - 0.4), 0, 0).setComponent(f, fs * h[f])); if (g) { g.what = name(u); return g; } }      // then over the part from the side the pointer is on
  const up = i => CN.copy(A(i)).applyQuaternion(p.mesh.quaternion).y, gf = Math.abs(up(f)) > 0.5 ? f : Math.abs(up(1)) >= Math.abs(up(2)) ? 1 : 2, gs = Math.sign(up(gf)) || 1, lat = gf === 1 ? 2 : 1;      // then the depth rod, stood beside the face that looks up
  const near = gf === f ? Math.sign(p.mesh.worldToLocal(CZ.copy(camera.position)).getComponent(lat)) || 1 : fs; return calRod(p, gf, gs, near, l.x) || calRod(p, gf, gs, -near, l.x);
}
function calSays(g) {                                        // for the label over the calipers: what they read, what that is, and the whole part
  const p = g.p, k = g.hole, what = k ? 'across the hole · ' + (k.through ? 'right through' : cmS(Math.round(k.depth * 100) / 100) + ' cm deep') : g.rodded ? g.what + ', by the depth rod' : g.what;
  return cmS(Math.round(g.r * 100) / 100) + ' cm\n' + what + ' · ' + dim(g.r) + ' mm\n' + sizeOf(p) + (p.skL || p.skR ? ' · ends cut at ' + deg(p.skL) + ' and ' + deg(p.skR) : '');
}
/* Every frame the calipers are in hand. A click holds them on the part where they are, so that the view can be turned and the reading looked at; a click again, or Esc, lets go. */
function calFrame(dt, pk, p, name) {
  if (CAL.pin && (CAL.pin.p.gone || !SB.pieces.includes(CAL.pin.p))) CAL.pin = null;
  const g = CAL.pin || (pk && p ? calGrip(p, pk) : null); CAL.now = g; CAL.want = g ? g.r : 3;
  if (CAL.slide) { CAL.open += (CAL.want - CAL.open) * Math.min(1, dt * 14); CAL.slide.position.x = CAL.open - 3; }
  if (!g) return { posed: false, tag: null, text: p ? calText(p, pk) + '. Too big to measure here: the jaws open only 15 cm.' : 'Point the calipers at a part and the jaws close on it. In a hole they measure its width and depth.' };
  const q = g.p; toolPose(name, q.mesh.localToWorld(CO.copy(g.o)), CQ.copy(q.mesh.quaternion).multiply(new THREE.Quaternion().setFromRotationMatrix(CM.makeBasis(g.X, g.Y, g.Z))), CAL.pin ? 1e4 : 26, q.mesh.localToWorld(CL.copy(g.at)), AXV[1]);
  return { posed: true, tag: { label: calSays(g), at: q.mesh.localToWorld(g.at.clone()) }, text: CAL.pin ? 'Held in place. Click or press Esc to let go.' : 'Click to hold them in place while you turn the view.' };
}
function calClick() { if (CAL.pin) CAL.pin = null; else if (CAL.now) { CAL.pin = CAL.now; clack(); } }
