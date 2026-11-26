// Kerf · Chisels, fret saws, rasps, nails and fitted joints.
'use strict';
/* ---------- joinery: chisels, fret saws, rasps, nails, and joints that hold by their shape */
const half = p => [p.hx, p.hy, p.hz], FP = new THREE.Plane(), FV = [V3(0, 0, 0), V3(0, 0, 0), V3(0, 0, 0), V3(0, 0, 0)];
const mkLine = col => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 260), 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: col, depthTest: false, transparent: true })); l.frustumCulled = false; l.renderOrder = 19; l.visible = false; return l; };
const outLine = mkLine(0xff6a4d), doneLine = mkLine(0x120a05);
function showOutline(line, p, ax, s, pts, closed, upTo) {     // a line drawn on a face of a part. upTo: only so much of its length
  if (line.parent !== p.mesh) p.mesh.add(line); const a = line.geometry.attributes.position, [iu, iv] = UV[ax], v = [0, 0, 0]; let k = 0, left = upTo == null ? Infinity : upTo;
  const put = q => { v[ax] = s; v[iu] = q[0]; v[iv] = q[1]; a.setXYZ(k++, v[0], v[1], v[2]); }, n = pts.length + (closed ? 1 : 0);
  for (let i = 0; i < n && k < 258; i++) { const q = pts[i % pts.length]; if (i && left < Infinity) { const o = pts[i - 1], d = Math.hypot(q[0] - o[0], q[1] - o[1]); if (d > left) { put([o[0] + (q[0] - o[0]) * left / d, o[1] + (q[1] - o[1]) * left / d]); break; } left -= d; } put(q); }
  line.geometry.setDrawRange(0, k); a.needsUpdate = true; line.visible = k > 1;
}
function flatFace(p, pk) {                                   // the flat face under the pointer, if it lies square to the part: which way it looks, where it is, and the spot pointed at
  const n = pk.face.normal, ax = Math.abs(n.x) > 0.999 ? 0 : Math.abs(n.y) > 0.999 ? 1 : Math.abs(n.z) > 0.999 ? 2 : -1; if (ax < 0) return null;
  const l = p.mesh.worldToLocal(FV[0].copy(pk.point)).toArray(); return { ax, sg: n.getComponent(ax) > 0 ? 1 : -1, s: Math.round(l[ax] * 1e4) / 1e4, l };
}
function facePoint(p, ax, s) {                               // where the pointer's line of sight meets the plane of that face, in the part's own measure
  const n = FV[1].copy(AXV[ax]).applyQuaternion(p.mesh.quaternion), o = p.mesh.localToWorld(FV[2].set(0, 0, 0).setComponent(ax, s)); FP.setFromNormalAndCoplanarPoint(n, o); ray.setFromCamera(mouse.ndc, camera);
  const w = ray.ray.intersectPlane(FP, FV[3]); return w ? p.mesh.worldToLocal(w).toArray() : null;
}
const magnet = (x, h) => x > h - 0.2 ? h + 0.5 : x < -h + 0.2 ? -h - 0.5 : x;      // a line drawn to within 2 mm of an edge runs out over it
function screenUp(p, ax) {                                   // which way along a face is up, as the player sees it
  const e = camera.matrixWorld.elements, u = FV[1].set(e[4], e[5], e[6]).applyQuaternion(QT.copy(p.mesh.quaternion).invert()).toArray(), [iu, iv] = UV[ax];
  return Math.abs(u[iu]) > Math.abs(u[iv]) ? [u[iu] > 0 ? 1 : -1, 0] : [0, u[iv] > 0 ? 1 : -1];
}

/* ---- chisel: drag out a rectangle on a face, then chop it down to the depth stop, a mallet blow at a time */
function chopRect(c) { return { ua: Math.min(c.u0, c.u1), ub: Math.max(c.u0, c.u1), va: Math.min(c.v0, c.v1), vb: Math.max(c.v0, c.v1) }; }
function chopPts(c) {
  const r = chopRect(c), { ua, ub, va, vb } = r; if (c.lean && !c.dove) { const k = Math.tan(c.lean), um = (ua + ub) / 2, long = c.ax === 2; return long ? [[ua + k * (va - (va + vb) / 2), va], [ub + k * (va - (va + vb) / 2), va], [ub + k * (vb - (va + vb) / 2), vb], [ua + k * (vb - (va + vb) / 2), vb]] : [[ua, va + k * (ua - um)], [ub, va + k * (ub - um)], [ub, vb + k * (ub - um)], [ua, vb + k * (ua - um)]]; }
  if (!c.dove) return [[ua, va], [ub, va], [ub, vb], [ua, vb]];
  const h = half(c.p), [iu, iv] = UV[c.ax], open = [ua < -h[iu], ub > h[iu], va < -h[iv], vb > h[iv]], n = open.filter(Boolean).length;      // a dovetail is narrow at its mouth and wider inside. The mouth is at the edge it runs out over, or where the drag began
  const m = n === 1 ? open.indexOf(true) : Math.abs(c.u1 - c.u0) >= Math.abs(c.v1 - c.v0) ? (c.u0 <= c.u1 ? 0 : 1) : (c.v0 <= c.v1 ? 2 : 3), f = (m < 2 ? ub - ua : vb - va) / 6;
  return m === 0 ? [[ua, va], [ub, va - f], [ub, vb + f], [ua, vb]] : m === 1 ? [[ua, va - f], [ub, va], [ub, vb], [ua, vb + f]] : m === 2 ? [[ua, va], [ub, va], [ub + f, vb], [ua - f, vb]] : [[ua - f, va], [ub + f, va], [ub, vb], [ua, vb]];
}
function chiselDown(pk, p, t) {
  const c = SB.chop; if (c && c.stage === 'chop') { if (p === c.p) { chopBlow(t); if (SB.chop) SB.chop.rep = 0.32; } else endChop(); return; }
  if (!p) return; SB.sel = p; const f = toolFace(p, pk, true); if (!f) { toast('The chisel needs a flat face to sit square on. Point at a flat face.'); return; }      // a dowel's side too: the flat laid to it (07f-round.js)
  const [iu, iv] = UV[f.ax], h = half(p), u = magnet(snap(f.l[iu]), h[iu]), v = magnet(snap(f.l[iv]), h[iv]); SB.chop = { p, ax: f.ax, sg: f.sg, s: f.s, u0: u, v0: v, u1: u, v1: v, stage: 'mark', dove: SB.dove, lean: SAW_ANGLES[SB.lean] * Math.PI / 180, depth: 0, rep: 0 };
}
function chopBlow(t) {
  const c = SB.chop, p = c.p, h = half(p), outer = Math.abs(c.s) >= h[c.ax] - 1e-3; c.depth = Math.min(c.stop, c.depth + t.bite / SPECIES[p.sp].hard); const thru = c.depth >= c.max - 1e-4;
  const top = outer ? c.s + c.sg : c.s + c.sg * 0.002, bot = thru ? -c.sg * (h[c.ax] + 1) : c.s - c.sg * c.depth, cut = { ax: c.ax, a0: Math.min(top, bot), a1: Math.max(top, bot), pts: chopPts(c) };
  const i = c.cut ? p.cuts.indexOf(c.cut) : -1; if (i >= 0) p.cuts[i] = cut; else p.cuts.push(cut); c.cut = cut; regeo(p); SB.swing = 0.09; hit(170, 0.55, 0.09, 900);
  const r = chopRect(c), [iu, iv] = UV[c.ax], l = [0, 0, 0]; l[c.ax] = c.s; l[iu] = clamp((r.ua + r.ub) / 2, -h[iu], h[iu]); l[iv] = clamp((r.va + r.vb) / 2, -h[iv], h[iv]); const w = p.mesh.localToWorld(V3(l[0], l[1], l[2])); dust(w.x, w.y + 0.3, w.z, 5, 2, 16, 0);
  if (c.depth >= c.stop - 1e-4) endChop();
}
function endChop() {
  const c = SB.chop; SB.chop = null; meter(null); if (!c || !c.cut) return; const r = chopRect(c), h = half(c.p), [iu, iv] = UV[c.ax], thru = c.depth >= c.max - 1e-4;
  toast(mm2(Math.min(r.ub, h[iu]) - Math.max(r.ua, -h[iu])) + ' × ' + mm2(Math.min(r.vb, h[iv]) - Math.max(r.va, -h[iv])) + ' mm, ' + (thru ? 'right through.' : mm2(c.depth) + ' mm deep.')); tighten(c.p); clack(); settleAll(); sbRefresh();
}
function chiselFrame(dt, t, pk, p, m) {
  let c = SB.chop, text = null; if (c && c.p.gone) c = SB.chop = null;
  if (c) { showOutline(outLine, c.p, c.ax, c.s + c.sg * 0.012, chopPts(c), true); const r = chopRect(c), h = half(c.p), [iu, iv] = UV[c.ax];
    if (c.stage === 'mark') text = 'A ' + (c.dove ? 'dovetail ' : '') + 'recess ' + mm2(Math.min(r.ub, h[iu]) - Math.max(r.ua, -h[iu])) + ' × ' + mm2(Math.min(r.vb, h[iv]) - Math.max(r.va, -h[iv])) + ' mm, ' + (SB.thru ? 'right through' : mm2(SB.stop) + ' mm deep') + (c.lean ? ', leaning ' + Math.abs(SAW_ANGLES[SB.lean]) + '°' : '') + '. Let go to mark it.';
    else { text = 'Chopped ' + mm2(c.depth) + ' of ' + mm2(c.stop) + ' mm deep. Hold the button to keep striking.'; meter('Depth', mm2(c.depth) + ' of ' + mm2(c.stop) + ' mm', c.depth / c.stop, 0, 0, false); if (S.down && pk && p === c.p) { c.rep -= dt; if (c.rep <= 0) { chopBlow(t); if (SB.chop) SB.chop.rep = 0.17; } } } }
  else if (p) { const f = toolFace(p, pk, false); if (!f) text = 'The chisel needs a flat face to sit square on. Point at a flat face.'; else if (f.round) text = 'Drag out the shape to chop here, ' + sideAt(p, f) + '.'; else if (p.st.kind !== 'box' && f.ax === 0) text = 'Drag out the shape to chop in the end, ' + (Math.hypot(f.l[1], f.l[2]) < 0.05 ? 'in its middle.' : mm2(Math.hypot(f.l[1], f.l[2])) + ' mm off its middle.');
    else { const h = half(p), nm = ['end', 'face', 'edge']; text = 'Drag out the shape to chop here, ' + UV[f.ax].map(i => cm2(h[i] - Math.abs(snap(f.l[i]))) + ' cm from the ' + nm[i]).join(' and ') + '.'; } }
  if (pk) toolOn(m, pk.point, pickN(pk), (SB.swing > 0 ? 2.2 : 0.1), 0, 0.4, 0, 45); return [text, !!pk];
}

/* ---- fret saw: mark an outline on a face (a ready shape, or drawn by hand), then saw round it. What falls out is a part too */
const FSHAPES = [['free', 'Freehand'], ['rect', 'Rectangle'], ['circle', 'Circle'], ['arch', 'Round arch'], ['ogive', 'Pointed arch'], ['diamond', 'Diamond']];
const fretSays = where => (SB.fshape ? 'Drag to mark a ' + FSHAPES[SB.fshape][1].toLowerCase() + ' here, ' : 'Drag to draw the line to saw along, from here: ') + where + '. Press\u00a0C for another shape.';      // what the coping saw and its kin do where they are pointed
function shapePts(kind, W, H) {                               // an outline standing on its base in a box W wide and H high: points going round anticlockwise, and which runs of them are arcs
  const w = W / 2, pts = [], arcs = [], arc = (cx, cy, r, a0, a1, n) => { const i0 = pts.length - 1; for (let i = 1; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } arcs.push([i0, pts.length - 1, cx, cy]); };
  if (kind === 'circle') { for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283185307; pts.push([w * Math.cos(a), H / 2 + H / 2 * Math.sin(a)]); } arcs.push([0, 28, 0, H / 2]); }
  else if (kind === 'diamond') pts.push([0, 0], [w, H / 2], [0, H], [-w, H / 2]);
  else if (kind === 'arch' && H < w) { const R = (w * w + H * H) / (2 * H), a = Math.atan2(R - H, w); pts.push([w, 0]); arc(0, H - R, R, a, Math.PI - a, 14); }
  else if (kind === 'arch') { pts.push([-w, 0], [w, 0]); if (H - w > 0.01) pts.push([w, H - w]); arc(0, H - w, w, 0, Math.PI, 18); if (H - w <= 0.01) pts.pop(); }
  else if (kind === 'ogive') { const r = Math.min(H, w * 1.5), y0 = H - r, e = (r * r - w * w) / (2 * w), rad = w + e, al = Math.atan2(r, e); pts.push([-w, 0], [w, 0]); if (y0 > 0.01) pts.push([w, y0]); arc(-e, y0, rad, 0, al, 10); arc(e, y0, rad, Math.PI - al, Math.PI, 10); if (y0 <= 0.01) pts.pop(); }
  else pts.push([-w, 0], [w, 0], [w, H], [-w, H]);
  return { pts, arcs };
}
function layShape(kind, ua, ub, va, vb, up) {                // a ready shape filling a box on a face, standing the way up points
  const W = up[0] ? vb - va : ub - ua, H = up[0] ? ub - ua : vb - va; if (W < 0.2 || H < 0.2) return null;
  const s = shapePts(kind, W, H), map = q => up[1] > 0 ? [(ua + ub) / 2 + q[0], va + q[1]] : up[1] < 0 ? [(ua + ub) / 2 - q[0], vb - q[1]] : up[0] > 0 ? [ua + q[1], (va + vb) / 2 - q[0]] : [ub - q[1], (va + vb) / 2 + q[0]];
  return { pts: s.pts.map(map), arcs: s.arcs.map(a => { const c = map([a[2], a[3]]); return [a[0], a[1], c[0], c[1]]; }), closed: true };
}
function fretShape(f) {                                      // the outline being marked, laid on the face. Null if it is not yet a shape that can be sawn
  const h = half(f.p), [iu, iv] = UV[f.ax];
  if (f.shape !== 'free') return layShape(f.shape, Math.min(f.u0, f.u1), Math.max(f.u0, f.u1), Math.min(f.v0, f.v1), Math.max(f.v0, f.v1), f.up);
  let P = f.path; if (P.length < 3) return null; let tol = 0.03, S2 = rdp(P, tol); while (S2.length > 90) { tol *= 1.6; S2 = rdp(P, tol); } P = S2;
  let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); const a = P[0], b = P[P.length - 1], out = q => Math.abs(q[0]) > h[iu] - 0.3 || Math.abs(q[1]) > h[iv] - 0.3;
  if (len > 2 && Math.hypot(a[0] - b[0], a[1] - b[1]) < Math.max(0.6, len * 0.04)) { P = P.slice(0, -1); if (P.length < 3) return null; return simple(P) ? { pts: ccw(P), arcs: [], closed: true } : { bad: 'The line crosses over itself. Draw it again.' }; }
  if (out(a) && out(b) && len > 0.5) {                        // a line from edge to edge: closed by going round the outside of the part, well clear of it
    const R = 3 * Math.hypot(h[iu], h[iv]) + 10, far = q => { const l = Math.hypot(q[0], q[1]) || 1; return [q[0] / l * R, q[1] / l * R]; };
    const on = (P, e, s) => { let i = e; while (i + s >= 0 && i + s < P.length && Math.hypot(P[i][0] - P[e][0], P[i][1] - P[e][1]) < 0.25) i += s; const d = [P[e][0] - P[i][0], P[e][1] - P[i][1]], l = Math.hypot(d[0], d[1]); if (l < 1e-6) return null;      /* an end that stops just short of the edge is carried straight on over it, as the blade goes: not turned toward the far side */
      for (let t = 0.05; t <= 1.5; t += 0.05) { const q = [P[e][0] + d[0] / l * t, P[e][1] + d[1] / l * t]; if (Math.abs(q[0]) > h[iu] + 0.05 || Math.abs(q[1]) > h[iv] + 0.05) return q; } return null; };
    const close = P => { const a = P[0], b = P[P.length - 1], A = far(a), B = far(b), Q = P.slice(); Q.push(B); let a0 = Math.atan2(B[1], B[0]), a1 = Math.atan2(A[1], A[0]); if (a1 <= a0) a1 += 6.283185307; for (let k = 1, n = Math.ceil((a1 - a0) / 0.6); k < n; k++) { const t = a0 + (a1 - a0) * k / n; Q.push([R * Math.cos(t), R * Math.sin(t)]); } Q.push(A); return Q; };
    const ea = on(P, 0, 1), eb = on(P, P.length - 1, -1), X = (ea ? [ea] : []).concat(P, eb ? [eb] : []), QX = close(X);
    if (simple(QX)) return { pts: ccw(QX), arcs: [], closed: false, n: X.length };
    const Q = close(P); return simple(Q) ? { pts: ccw(Q), arcs: [], closed: false, n: P.length } : { bad: 'The line crosses over itself. Draw it again.' }; }
  return { bad: 'Finish the line where it began, or run it from one edge of the part to another.' };
}
function rdp(P, tol) { if (P.length < 3) return P.slice(); const a = P[0], b = P[P.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; let mx = 0, mi = 0;
  for (let i = 1; i < P.length - 1; i++) { const d = l < 1e-6 ? Math.hypot(P[i][0] - a[0], P[i][1] - a[1]) : Math.abs((P[i][0] - a[0]) * dy - (P[i][1] - a[1]) * dx) / l; if (d > mx) { mx = d; mi = i; } }
  return mx <= tol ? [a, b] : rdp(P.slice(0, mi + 1), tol).slice(0, -1).concat(rdp(P.slice(mi), tol)); }
function ccw(P) { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - a[1] * b[0]; } return s < 0 ? P.slice().reverse() : P; }
function simple(P) { const n = P.length, o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const a = P[i], b = P[(i + 1) % n], c = P[j], d = P[(j + 1) % n]; if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return false; } return true; }
function inset(P, k) {                                       // the same outline, smaller all round by the width of the blade
  const n = P.length, N = P.map((a, i) => { const b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  return P.map((a, i) => { const n1 = N[(i + n - 1) % n], n2 = N[i], d = Math.max(0.3, 1 + n1[0] * n2[0] + n1[1] * n2[1]); return [a[0] + (n1[0] + n2[0]) * k / d, a[1] + (n1[1] + n2[1]) * k / d]; });
}
function fretDown(pk, p, t) {
  const f = SB.fret; if (f && f.stage === 'saw') { if (p !== f.p) { SB.fret = null; toast('Left unsawn.'); } return; }
  if (!p) return; SB.sel = p; if (!loose(p)) { toast('Glued parts can\'t be sawn. Knock it loose with the mallet first.'); return; }
  const fc = toolFace(p, pk, true); if (!fc) { toast('Draw the shape on a flat face.'); return; }      // on a dowel, on the flat laid to its side, and sawn through it (07f-round.js)
  const [iu, iv] = UV[fc.ax], free = FSHAPES[SB.fshape][0] === 'free', u = free ? fc.l[iu] : snap(fc.l[iu]), v = free ? fc.l[iv] : snap(fc.l[iv]);
  SB.fret = { p, ax: fc.ax, sg: fc.sg, s: fc.sg * half(p)[fc.ax], stage: 'mark', shape: FSHAPES[SB.fshape][0], u0: u, v0: v, u1: u, v1: v, path: [[u, v]], up: screenUp(p, fc.ax), prog: 0 };
}
/* A blade cannot start in the middle of a board. For a shape that lies inside the part (a circle, a window) a hole is drilled through the waste first and the blade threaded
   through it: on a coping saw or a wire saw one end of the blade is let go from the frame, passed through and fixed again; a mawashibiki goes in at its point. The hole is
   anywhere inside the line, or within a centimetre outside it, and goes right through. The cut begins where the line is nearest the hole. A line run in from an edge needs none. */
function threadHole(f) {
  const [iu, iv] = UV[f.ax], P = f.out.pts, T = half(f.p)[f.ax] * 2, inside = (u, v) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > v) !== (b[1] > v) && u < (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const toLine = (u, v) => { let d = Infinity; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey || 1, t = clamp(((u - a[0]) * ex + (v - a[1]) * ey) / L2, 0, 1); d = Math.min(d, Math.hypot(u - a[0] - ex * t, v - a[1] - ey * t)); } return d; };
  for (const h of f.p.holes) { if (h.ax !== f.ax || !realHole(h) || !(h.through || h.depth >= T - 0.05)) continue; const u = h.p[iu], v = h.p[iv]; if (inside(u, v) || toLine(u, v) < 1 + h.d / 2) return [u, v]; }
  return null;
}
function threadAt(f, c) {                                    // start the saw where the line passes nearest the hole
  if (!f.out.closed) return; const P = f.show; let bi = 0, bd = Infinity; for (let i = 0; i < P.length; i++) { const d = Math.hypot(P[i][0] - c[0], P[i][1] - c[1]); if (d < bd) { bd = d; bi = i; } }
  f.show = P.slice(bi).concat(P.slice(0, bi)); f.need = false; f.hole = c;
}
function fretUp() {
  const f = SB.fret; if (!f || f.stage !== 'mark') return; const s = fretShape(f); if (!s || s.bad) { SB.fret = null; if (s) toast(s.bad); return; }
  let len = 0; const n = s.closed ? s.pts.length : s.n - 1; for (let i = 0; i < n; i++) { const a = s.pts[i], b = s.pts[(i + 1) % s.pts.length]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  f.stage = 'saw'; f.out = s; f.len = len; f.show = s.closed ? s.pts : s.pts.slice(0, s.n); el.keys.textContent = 'Hold the button and drag up and down to saw round the line · Esc: leave it';
  if (s.closed) { const c = threadHole(f); if (c) { threadAt(f, c); toast('The blade is threaded through your hole.'); } else { f.need = true; if (SB.slot.drill === 'tslot') SB.slot.drill = 'cordless'; toast('The line doesn\'t reach an edge, so the blade has to go in through a hole. Drill a hole right through, inside the line (key 5), then come back to this saw.'); } }      /* key 5 then brings a bit, not the T-slot cutter */
  if (!f.need) { f.wait = fretCheck(f, tool()); if (f.wait) toast(f.wait); }
}
function fretFinish(t) {
  const f = SB.fret, p = f.p, s = f.out, h = half(p), was = SB.sel === p; SB.fret = null; meter(null); S.spd = 0;
  const cut = { ax: f.ax, a0: -h[f.ax] - 1, a1: h[f.ax] + 1, pts: s.pts, arcs: s.arcs }, inner = { ax: cut.ax, a0: cut.a0, a1: cut.a1, pts: s.closed ? inset(s.pts, t.kerf) : s.pts, arcs: s.arcs, keep: 1 };
  const w = p.mesh.localToWorld(V3(0, 0, 0)); dust(w.x, w.y, w.z, 22, 6, 14, 0); clack();
  const a = s.closed && !SB.offcut ? null : remake(p, { cuts: p.cuts.concat([inner]), keepH: h2 => true }), b = addCut(p, cut);
  if (was) SB.sel = b || a; toast(a && b ? 'Sawn out. The piece that came away is a part of its own.' : 'Sawn out.'); setTool(SB.tool); settleAll(); sbRefresh();
}
function fretFrame(dt, t, pk, p, m) {
  let f = SB.fret, text = null, sawOn = false; if (f && f.p.gone) f = SB.fret = null;
  if (f && f.stage === 'mark') { const s = fretShape(f); if (s && !s.bad) { showOutline(outLine, f.p, f.ax, f.s + f.sg * 0.012, s.closed ? s.pts : s.pts.slice(0, s.n), s.closed); cutPath(f.p, f.ax, f.sg, f.s, s.closed ? s.pts : s.pts.slice(0, s.n), s.closed); } else if (f.shape === 'free' && f.path.length > 1) showOutline(outLine, f.p, f.ax, f.s + f.sg * 0.012, f.path.length > 250 ? rdp(f.path, 0.05) : f.path, false);
    text = f.shape === 'free' ? 'Draw the line to saw along.' : 'The shape is ' + mm2(Math.abs(f.u1 - f.u0)) + ' × ' + mm2(Math.abs(f.v1 - f.v0)) + ' mm. Let go to mark it.'; }
  else if (f && f.stage === 'saw' && (f.need || f.prog === 0)) {                               // marked, not yet begun: is there a hole, air under the line, an edge for the frame? Asked again every frame, as the board is moved
    if (f.need) { const c = threadHole(f); if (c) { threadAt(f, c); toast('The blade is threaded through your hole.'); } } f.wait = f.need ? null : fretCheck(f, t);
    showOutline(outLine, f.p, f.ax, f.s + f.sg * 0.012, f.show, f.out.closed); cutPath(f.p, f.ax, f.sg, f.s, f.show, f.out.closed, 0);
    if (f.need || f.wait) { if (pk) fretPose(m, pk.point, pickN(pk), 0, 30); return [f.need ? 'Drill a hole right through, inside the line (key 5): the blade goes in through it.' : f.wait, !!pk, false, false]; } }
  if (f && !f.need && !f.wait && f.stage === 'saw') { showOutline(outLine, f.p, f.ax, f.s + f.sg * 0.012, f.show, f.out.closed); showOutline(doneLine, f.p, f.ax, f.s + f.sg * 0.014, f.show, f.out.closed, f.prog); cutPath(f.p, f.ax, f.sg, f.s, f.show, f.out.closed, f.prog);      // drawn thick, over the saw (08g-cutline.js)
    let left = f.prog, at = f.show[0]; const P = f.show, n = P.length + (f.out.closed ? 1 : 0); for (let i = 1; i < n; i++) { const a = P[i - 1], b = P[i % P.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d >= left) { at = [a[0] + (b[0] - a[0]) * left / (d || 1), a[1] + (b[1] - a[1]) * left / (d || 1)]; break; } left -= d; at = b; }
    const [iu, iv] = UV[f.ax], l = [0, 0, 0]; l[f.ax] = f.s; l[iu] = at[0]; l[iv] = at[1]; fretHold(m, f, at, Math.sin(S.time * 18) * (S.down ? 0.9 : 0), 40);
    meter('Sawn', Math.round(f.prog / f.len * 100) + '%', f.prog / f.len, 0, 0, false); sawOn = true; aSet('sawBP', 'frequency', S.sawDir > 0 ? 2600 : 1900, 0.02); aSet('sawG', 'gain', clamp(S.spd / 1700, 0, 1) * 0.3 * (S.down ? 1 : 0)); return ['Sawing along the line: ' + mm1(f.len - f.prog) + ' mm to go. Hold the button and drag up and down.', true, false, true]; }
  else if (p && !f) { const fc = toolFace(p, pk, false); if (!loose(p)) text = 'Glued parts can\'t be sawn. Knock it loose with the mallet first.'; else if (!fc) text = 'Draw the shape on a flat face.'; else if (fc.round) text = fretSays(sideAt(p, fc));
    else { const h = half(p), nm = ['end', 'face', 'edge']; text = fretSays(UV[fc.ax].map(i => cm2(h[i] - Math.abs(snap(fc.l[i]))) + ' cm from the ' + nm[i]).join(' and ')); } }
  if (pk) fretPose(m, pk.point, pickN(pk), 0, 30); return [text, !!pk, false, sawOn];
}

/* ---- rasp, knife, drawknife: take the corner off an edge. The new corners can be taken off in turn, which is how a square block becomes a round shape */
function nearCrease(p, l) {
  let best = null, bd = 1.5; for (const e of partCreases(p)) { if (e.seam) continue; const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1], dz = e.b[2] - e.a[2], L2 = dx * dx + dy * dy + dz * dz; if (L2 < 0.04) continue; const t = clamp(((l[0] - e.a[0]) * dx + (l[1] - e.a[1]) * dy + (l[2] - e.a[2]) * dz) / L2, 0, 1), c = [e.a[0] + dx * t, e.a[1] + dy * t, e.a[2] + dz * t], d = Math.hypot(c[0] - l[0], c[1] - l[1], c[2] - l[2]);
    if (d < bd) { bd = d; const L = Math.sqrt(L2); best = { c, e: [dx / L, dy / L, dz / L], n1: e.n1, n2: e.n2, a: e.a, b: e.b, soft: e.soft }; } }
  if (!best) return null; const B = best, same = (u, v) => kdot(u, v) > 0.9999, at = q => (q[0] - B.c[0]) * B.e[0] + (q[1] - B.c[1]) * B.e[1] + (q[2] - B.c[2]) * B.e[2], off = q => { const t = at(q); return Math.hypot(q[0] - B.c[0] - B.e[0] * t, q[1] - B.c[1] - B.e[1] * t, q[2] - B.c[2] - B.e[2] * t); };
  let s0 = at(B.a), s1 = at(B.b), grew = true; if (s0 > s1) { const t = s0; s0 = s1; s1 = t; }             // the same corner often comes in several lengths end to end: they are worked as one
  const kin = partCreases(p).filter(e => ((same(e.n1, B.n1) && same(e.n2, B.n2)) || (same(e.n1, B.n2) && same(e.n2, B.n1))) && off(e.a) < 1e-3 && off(e.b) < 1e-3).map(e => { const a = at(e.a), b = at(e.b); return a < b ? [a, b] : [b, a]; });
  while (grew) { grew = false; for (const k of kin) if (k[0] < s1 + 1e-3 && k[1] > s0 - 1e-3 && (k[0] < s0 - 1e-6 || k[1] > s1 + 1e-6)) { s0 = Math.min(s0, k[0]); s1 = Math.max(s1, k[1]); grew = true; } }
  B.s0 = s0; B.s1 = s1; if (B.soft) { B.s0 = -Infinity; B.s1 = Infinity; } return B;      // where one side is round (a dowel's end), the flat runs on across the round as far as the tool reaches
}
function raspCut(r, t) {
  if (r.F) return facetCut(r.p, r.F, t.sizes[sizeI(t)], t.leaves ? Math.max(r.p.rough, t.leaves) : Math.min(r.p.rough, 0.2));      // on a round, where there is no corner: a flat (07f-round.js)
  const p = r.p, e = r.e, nb = [e.n1[0] + e.n2[0], e.n1[1] + e.n2[1], e.n1[2] + e.n2[2]], nl = Math.hypot(nb[0], nb[1], nb[2]); if (nl < 1e-4) return; nb[0] /= nl; nb[1] /= nl; nb[2] /= nl;
  const d = t.sizes[sizeI(t)] * Math.min(2, Math.hypot(e.n1[0] - e.n2[0], e.n1[1] - e.n2[1], e.n1[2] - e.n2[2]) / nl);      // the flat it leaves is as wide on a blunt corner as on a square one, so it takes less off
  const c = e.c, R = d * 3 + 0.3, L = t.len / 2, ec = kdot(e.e, c), t1 = Math.min(L, e.s1), t0 = Math.max(-L, e.s0), K = [[-nb[0], -nb[1], -nb[2], -(kdot(nb, c) - d)], [e.n1[0], e.n1[1], e.n1[2], kdot(e.n1, c)], [e.n2[0], e.n2[1], e.n2[2], kdot(e.n2, c)]], cut = { K };     // the wedge between the two faces and the new flat, and nothing beyond it
  if (t1 - t0 < 0.02) return; K.push([e.e[0], e.e[1], e.e[2], ec + t1], [-e.e[0], -e.e[1], -e.e[2], -(ec + t0)]); const m = Math.max(t1, -t0) + R + d; cut.lo = c.map(v => v - m); cut.hi = c.map(v => v + m);
  const w = p.mesh.localToWorld(V3(c[0], c[1], c[2])); dust(w.x, w.y + 0.2, w.z, 3, 1.5, 9, 0); const q = addCut(p, cut); if (q) { q.rough = t.leaves ? Math.max(q.rough, t.leaves) : Math.min(q.rough, 0.2); applyLook(q); } scratch(); return q;
}
/* A drawknife is pulled toward you along the grain, a handle in each hand, over a part held lying in a vise or a shavehorse: it wants a stroke longer than its blade, and it does
   not chop down into end grain. A knife (the kiridashi) pares: one controlled stroke away from you takes one facet; it is not rubbed to and fro like a rasp. */
function drawWhy(p, pk) {
  const up = V3(0, 1, 0).applyQuaternion(p.mesh.quaternion.clone().invert()), f = faceOf(pk);
  if (Math.abs(up.x) > 0.7) return 'A drawknife is pulled along a part lying down. Lay it flat: take the Hand (key 1), click it, and press T or F.';
  if (p.hx * 2 < 20) return 'At ' + cmS(p.hx * 2) + ' cm, this part is shorter than the drawknife\'s blade. Use the spokeshave or the kiridashi.';
  if (f.ax === 0) return 'A drawknife works along the grain, not into the end. Point at a long corner, or the side of a dowel.';
  return null;
}
function raspFrame(dt, t, pk, p, m) {
  let text = null, rub = false; SB.rasp = null;
  if (p && t.id === 'drawknife') { const why = drawWhy(p, pk); if (why) { toolOn(m, pk.point, pickN(pk), 0.8, 0, cam.caz + 0.6, 0, 34); return [why, true, false]; } }
  if (p && t.knife && SB.knifed) return ['Let go and stroke again: a knife takes one slice per stroke.', true, false];
  if (S.down && SB.raspHold && !SB.raspHold.p.gone) { SB.rasp = SB.raspHold; if (p) toolOn(m, pk.point, pickN(pk), 0.1, 0, cam.caz + 0.6, 0, 34); return [t.pull ? 'Drawing it toward you along the corner.' : 'Working the corner.', !!p, true]; }      // a stroke keeps to the corner it began on, as a plane's does to its face
  if (p) { { const l = p.mesh.worldToLocal(FV[0].copy(pk.point)).toArray(), F0 = p.st.kind !== 'box' ? facetAt(p, pk, t.len) : null, e = F0 ? null : nearCrease(p, l), F = F0 || (e ? null : facetAt(p, pk, t.len));      // on a dowel's side, a flat; at its end, a chamfer
    if (F) { SB.rasp = { p, F }; showFacet(p, F); text = 'Takes a flat ' + mm2(t.sizes[sizeI(t)]) + ' mm deep off the round here. Hold the button and rub.'; rub = S.down; }
    else if (!e) text = 'Point at a corner of the wood to take it off.'; else { SB.rasp = { p, e }; const L = t.len / 2, a = e.c.map((v, i) => v + e.e[i] * Math.max(-L, e.s0) + (e.n1[i] + e.n2[i]) * 0.01), b = e.c.map((v, i) => v + e.e[i] * Math.min(L, e.s1) + (e.n1[i] + e.n2[i]) * 0.01);
      if (outLine.parent !== p.mesh) p.mesh.add(outLine); const g = outLine.geometry.attributes.position; g.setXYZ(0, a[0], a[1], a[2]); g.setXYZ(1, b[0], b[1], b[2]); g.needsUpdate = true; outLine.geometry.setDrawRange(0, 2); outLine.visible = true;
      text = 'Takes ' + mm2(t.sizes[sizeI(t)]) + ' mm off this corner. Hold the button and rub along it.'; rub = S.down; } }
    if (m === 'rasp' || m === 'mucuo') { const e = SB.rasp && SB.rasp.e, F = SB.rasp && SB.rasp.F, q = p.mesh.quaternion, out = e ? VD.set(e.n1[0] + e.n2[0], e.n1[1] + e.n2[1], e.n1[2] + e.n2[2]).normalize().applyQuaternion(q) : F ? VD.set(F.n[0], F.n[1], F.n[2]).applyQuaternion(q) : VD.copy(pickN(pk));
      raspPose(m, VE.copy(pk.point).addScaledVector(out, S.down ? 0.05 : 0.7), e ? VC.set(e.e[0], e.e[1], e.e[2]).applyQuaternion(q) : F ? VC.set(1, 0, 0).applyQuaternion(q) : null, out, S.down ? Math.sin(S.time * 15) * 1.6 : 0, 34); }
    else toolOn(m, pk.point, pickN(pk), (S.down ? 0.1 : 0.8), 0, cam.caz + 0.6, 0, 34); }
  return [text, !!p, rub];
}

/* ---- nails. One is driven through a part into whatever lies behind it, and the two are then one piece */
const NAILM = [steel, std(0x2b2724, 0.55, 0.6), bamboo], NAILN = ['Wire nail', 'Wakugi', 'Bamboo nail'];
function nailMesh(n) {
  const g = new THREE.Group(), k = clamp(n.len / 4, 0.55, 1.3), m = NAILM[n.t];
  if (n.t === 0) { part(g, cyl(0.24 * k, 0.24 * k, 0.05, 14), m, 0, 0.025, 0); part(g, cyl(0.07 * k, 0.07 * k, n.len, 8), m, 0, -n.len / 2, 0); }
  else if (n.t === 1) { part(g, bx(0.46 * k, 0.11, 0.46 * k), m, 0, 0.055, 0); part(g, bx(0.15 * k, n.len, 0.15 * k), m, 0, -n.len / 2, 0); }
  else part(g, cyl(0.17 * k, 0.15 * k, n.len + 0.02, 10), m, 0, -n.len / 2 + 0.01, 0);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}
function seatNail(n) { const up = n.len - n.sunk; n.mesh.position.set(n.p[0] + n.n[0] * up, n.p[1] + n.n[1] * up, n.p[2] + n.n[2] * up); }
function addNail(p, n) { n.mesh = nailMesh(n); n.mesh.quaternion.setFromUnitVectors(AXV[1], FV[0].set(n.n[0], n.n[1], n.n[2])); p.mesh.add(n.mesh); p.nails.push(n); seatNail(n); return n; }
function pullNail(p, n) { p.mesh.remove(n.mesh); const i = p.nails.indexOf(n); if (i >= 0) p.nails.splice(i, 1); }
function inPart(q, w) { const l = q.mesh.worldToLocal(FV[3].copy(w)); if (q.cells) { const x = [l.x, l.y, l.z]; return q.cells.some(c => inCell(c, x, 1e-4)); } return Math.abs(l.x) <= q.hx && (q.st.kind === 'box' ? Math.abs(l.y) <= q.hy && Math.abs(l.z) <= q.hz : Math.hypot(l.y, l.z) <= q.st.r); }
function nailReach(p, n) {                                   // the other parts a nail's shank passes into, and how far into each
  const o = p.mesh.localToWorld(V3(n.p[0], n.p[1], n.p[2])), d = V3(-n.n[0], -n.n[1], -n.n[2]).applyQuaternion(p.mesh.quaternion), got = new Map(), w = FV[2];
  for (let s = 0.1; s <= n.len + 1e-6; s += 0.1) { w.copy(o).addScaledVector(d, s); for (const q of SB.pieces) if (q !== p && q.box.containsPoint(w) && inPart(q, w)) got.set(q, (got.get(q) || 0) + 0.1); }
  return got;
}
function nailSpot(p, pk) { const n = pk.face.normal, l = p.mesh.worldToLocal(FV[0].copy(pk.point)).toArray(), f = flatFace(p, pk); if (f) for (const i of UV[f.ax]) l[i] = snap(l[i]); return { l, n: [n.x, n.y, n.z], f }; }
function joinTo(p, list) { for (const q of list) if (q.grp !== p.grp) { const g = q.grp; for (const r of SB.pieces) if (r.grp === g) r.grp = p.grp; } const all = groupOf(p); for (const q of all) q.float = false; return all; }
function nailDown(pk, p, t) {
  const nl = SB.nailing; if (nl && nl.p.gone) SB.nailing = null;
  if (SB.nailing && pk) { const n = SB.nailing.n, q = SB.nailing.p, up = n.len - n.sunk, w = q.mesh.localToWorld(V3(n.p[0] + n.n[0] * up, n.p[1] + n.n[1] * up, n.p[2] + n.n[2] * up)); if (w.distanceTo(pk.point) > n.len + 2.5) { pullNail(q, n); SB.nailing = null; } }
  if (SB.nailing) { const n = SB.nailing.n, q = SB.nailing.p; n.sunk = Math.min(n.len, n.sunk + n.len * 0.3 / SPECIES[q.sp].hard); seatNail(n); SB.swing = 0.15; hit(n.t === 2 ? 240 : 760, 0.4, 0.06, n.t === 2 ? 1100 : 3000);
    if (n.sunk >= n.len - 1e-4) { SB.nailing = null; const got = [...nailReach(q, n)].filter(x => x[1] >= 0.3).map(x => x[0]); thunk();
      if (got.length) { const all = joinTo(q, got); toast('Nailed. ' + all.length + ' parts are now one piece.'); settleAll(); sbRefresh(); } else toast('Driven in. It reaches no other part, so it holds nothing.'); }
    return; }
  if (!p) return; SB.sel = p; const g = nailSpot(p, pk), len = t.lens[lenI(t)]; SB.nailing = { p, n: addNail(p, { p: g.l, n: g.n, len, t: t.nt, sunk: len * 0.25 }) }; SB.swing = 0.15; hit(t.nt === 2 ? 240 : 760, 0.3, 0.05, t.nt === 2 ? 1100 : 3000);
}
function nailFrame(dt, t, pk, p, m) {
  let nl = SB.nailing, text = null; if (nl && nl.p.gone) nl = SB.nailing = null; const len = t.lens[lenI(t)];
  if (nl) { const n = nl.n, up = n.len - n.sunk + 0.15, w = nl.p.mesh.localToWorld(V3(n.p[0] + n.n[0] * up, n.p[1] + n.n[1] * up, n.p[2] + n.n[2] * up)); strikePose(m, w, VE.set(n.n[0], n.n[1], n.n[2]).applyQuaternion(nl.p.mesh.quaternion), SB.swing > 0 ? 0 : 0.3, SB.swing > 0 ? 90 : 16); return ['Click to strike again: ' + mm2(n.len - n.sunk) + ' mm still sticks out.', true]; }
  if (p) { const g = nailSpot(p, pk), r = [...nailReach(p, { p: g.l, n: g.n, len })].sort((a, b) => b[1] - a[1])[0]; strikePose(m, pk.point, VE.set(g.n[0], g.n[1], g.n[2]).applyQuaternion(p.mesh.quaternion), 0.3, 26);
    text = 'A ' + dim(len) + ' mm ' + NAILN[t.nt].toLowerCase() + (r && r[1] >= 0.3 ? ' here goes ' + mm2(r[1]) + ' mm into the part behind. Click to drive it.' : ' here reaches no other part, so it would hold nothing.'); }
  return [text, !!p];
}

/* ---- joints that hold by their shape: a part sitting in a mortise, a notch or a hole of another can be driven home, and the two then move as one */
const housed = (a, q) => inHole(a, q) || inHole(q, a) || ((a.cells || q.cells) && obbHit(a, q, 0.1) && !solidHit(a, q, EPS));
/* ---- the mallet's blow: drawn back, brought down, left lying on the wood for a moment, lifted again. The knock, the dust and what becomes of the joint all come as it lands, not at the click. */
const BLOW = [0.11, 0.18, 0.36, 0.62];                      // seconds from the click: drawn back by, lands at, lifts from, over at
function blowRaise(t) { const e = x => x * x * (3 - 2 * x); return t < BLOW[0] ? 0.3 + 0.5 * e(t / BLOW[0]) : t < BLOW[1] ? 0.8 * (1 - Math.pow((t - BLOW[0]) / (BLOW[1] - BLOW[0]), 2)) : t < BLOW[2] ? 0 : 0.3 * e(Math.min(1, (t - BLOW[2]) / (BLOW[3] - BLOW[2]))); }
function blowLands(b) {
  const p = b.p; if (p.gone) return; dust(b.at.x, b.at.y + 0.2, b.at.z, 9, 2.5, 6, 0);
  const went = b.drive ? driveDowel(p, b.n) : 0; if (went) b.at.addScaledVector(b.n, -went);                 // the mallet follows the dowel in
  if (sbFit(p, true)) return;
  if (went) { hit(150, 0.6, 0.1, 600); toast('Driven in ' + mm2(went) + ' mm.'); settleAll(); sbRefresh(); }
  else if (loose(p)) { hit(150, 0.4, 0.1, 600); toast('It isn\'t glued, nailed or in a joint, so there is nothing to knock loose.'); } else knock(p);
}
/* Where a blow falls and which way the wood looks there. A dowel that sits in a hole is struck square on its end, the end nearer the pointer, whichever part of it was pointed at. */
function blowAim(p, pk) {
  if (p.st.kind === 'round' && SB.pieces.some(q => q !== p && inHole(p, q))) { const a = V3(1, 0, 0).applyQuaternion(p.mesh.quaternion), s = a.dot(VA.copy(pk.point).sub(p.mesh.position)) < 0 ? -1 : 1; return { at: p.mesh.position.clone().addScaledVector(a, s * p.hx), n: a.multiplyScalar(s), drive: true }; }
  return { at: pk.point.clone(), n: pickN(pk).clone(), drive: false };
}
/* How far a blow on the end that looks along n can send a dowel into the holes it sits in: until that end is flush with the wood it goes into, and no deeper than a hole that has a bottom. */
function dowelRoom(d, n) {
  const a = V3(1, 0, 0).applyQuaternion(d.mesh.quaternion), o = d.mesh.position; let mouth = Infinity, room = Infinity;
  for (const q of SB.pieces) { if (q === d) continue; for (const h of q.holes) {
    if (Math.abs(h.d - d.st.r * 2) > 0.11) continue; const N = V3(0, 0, 0).copy(AXV[h.ax]).multiplyScalar(h.sg).applyQuaternion(q.mesh.quaternion); if (Math.abs(a.dot(N)) < 0.995) continue;
    const S = q.mesh.localToWorld(V3(h.p[0], h.p[1], h.p[2])), rel = S.clone().sub(o); if (rel.addScaledVector(a, -rel.dot(a)).length() > 0.12) continue;
    const m1 = -S.sub(o).dot(n), m2 = m1 + h.depth * N.dot(n), near = Math.min(m1, m2), far = Math.max(m1, m2); if (far < -d.hx - 0.05 || near > d.hx - 0.05) continue;                          // measured the way it travels; a hole wholly behind it, or one it has not yet reached, is not one it is in
    mouth = Math.min(mouth, near); if (!h.through) room = Math.min(room, far - d.hx); } }
  return mouth === Infinity ? 0 : Math.max(0, Math.min(mouth + d.hx, room));
}
function driveDowel(d, n) {                                  // one blow: 10 mm at most, less if that is all the room there is, and not into solid wood. Says how far it went
  const go = Math.min(1, dowelRoom(d, n)); if (go < 0.03) return 0; drawTo(d); unstick([d]); const from = d.mesh.position.clone();
  for (const k of [1, 0.5, 0.25]) { d.mesh.position.copy(from).addScaledVector(n, -go * k); touch(d); if (!hits([d])) return go * k; }
  d.mesh.position.copy(from); touch(d); return 0;
}
function fitMates(p) { const mine = groupOf(p), found = new Set(); for (const q of SB.pieces) if (q.grp !== p.grp && !found.has(q) && mine.some(a => housed(a, q))) found.add(q); return [...found]; }
function sbFit(p, quiet) {
  const got = fitMates(p); if (!got.length) { if (!quiet) toast('There is no joint here to drive home. One part has to sit in a hole, a slot or a notch in the other.'); return false; }
  const all = joinTo(p, got); hit(150, 0.7, 0.12, 600); toast('Driven home. ' + all.length + ' parts hold each other, with no glue.'); settleAll(); sbRefresh(); return true;
}
function copyParts(p, mirror) {                              // another of the same: a part, or a whole joined piece, made again beside the first. mirror 0 or 2: its mirror image, as in a glass standing square to x (left to right) or to z
  const ps = groupOf(p), b = gbox(ps).clone(), dz = b.max.z - b.min.z + 3, toZ = b.max.z + dz < 44 ? dz : b.min.z - dz > -44 ? -dz : 0, toX = toZ ? 0 : b.max.x - b.min.x + 3, made = [], m = mirror === 0 || mirror === 2 ? mirror : null, c = b.getCenter(V3(0, 0, 0));
  for (const q of ps) { const r = m == null ? partFrom(partState(q), []) : mirrorOf(q, m, c); if (r) made.push(r); } if (!made.length) return;
  const g = made[0].id; for (const r of made) { r.grp = g; r.float = false; } moveGroup(made, toX, toZ || toX ? 0 : b.max.y - b.min.y + 2, toZ); if (hits(made)) { let up = 0; while (hits(made) && up < 200) { moveGroup(made, 0, 2, 0); up += 2; } } fall(made);
  SB.sel = made[0]; SB.hold = made[0].grp; thunk(); toast((m == null ? 'Made again' : 'Made again as its mirror image') + (made.length > 1 ? ': ' + made.length + ' parts.' : '.')); sbRefresh();
}
/* A mirror image is the same part with its own length reversed (its left end made its right), turned so that it stands as the reflection of the first: everything written down about
   it (the cuts, the holes, the nails, the angled ends, the lines across it) is turned end for end, and its paint and carving are flipped onto the faces they now belong to. */
const MM = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
function mirrorOf(q, m, c) {
  const o = partState(q), flipX = (P, j) => { const n = P.length; return P.map((_, i) => { const v = P[(n - i) % n].slice(); v[j] = -v[j]; return v; }); };      /* reversed so the outline still goes round anticlockwise: point i becomes n - i */
  delete o.a; if (o.k) o.k = [-o.k[1], -o.k[0]];
  if (o.h) o.h = o.h.map(h => { h = h.slice(); h[2] = -h[2]; if (h[0] === 0) h[1] = -h[1]; return h; });
  if (o.n) o.n = o.n.map(n => { n = n.slice(); n[0] = -n[0]; n[3] = -n[3]; return n; });
  if (o.m) o.m = o.m.filter(k => k.length <= 5).map(k => { k = k.slice(); if (!(k[2] & 1)) { k[0] = -k[0]; if (k.length === 5) k[4] = -k[4]; } return k; });      /* lines across it, and along it; a crow's foot or a short stroke is left off */
  if (o.c) o.c = o.c.map(k => {
    if (k.K) { const r = { K: k.K.map(v => { v = v.slice(); v[0] = -v[0]; if (v.length > 4) { if (UV[v[4]][0] === 0) v[5] = -v[5]; if (UV[v[4]][1] === 0) v[6] = -v[6]; } return v; }) }; if (k.sh) r.sh = k.sh; if (k.lo) { r.lo = [-k.hi[0], k.lo[1], k.lo[2]]; r.hi = [-k.lo[0], k.hi[1], k.hi[2]]; } return r; }
    const r = Object.assign({}, k); if (k.x === 0) { r.r = [-k.r[1], -k.r[0]]; return r; }
    const P = []; for (let i = 0; i + 1 < k.p.length; i += 2) P.push([k.p[i], k.p[i + 1]]); const j = UV[k.x][0] === 0 ? 0 : 1, n = P.length; r.p = [].concat(...flipX(P, j));
    if (k.s) r.s = k.s.map(a => { const b = [n - a[1], n - a[0], a[2], a[3]]; b[2 + j] = -b[2 + j]; return b; }); return r; });
  const S = MM[0].makeScale(m === 0 ? -1 : 1, 1, m === 2 ? -1 : 1), R = MM[1].makeRotationFromQuaternion(q.mesh.quaternion), M = MM[2].makeScale(-1, 1, 1), Q = new THREE.Quaternion().setFromRotationMatrix(R.premultiply(S).multiply(M));
  const P = q.mesh.position.clone().sub(c).applyMatrix4(S).add(c); o.p = P.toArray(); o.q = Q.toArray();
  const r = partFrom(o, []); if (!r) return null;
  const flip = (src, up) => { const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height; const x = cv.getContext('2d'); x.translate(up ? 0 : cv.width, up ? cv.height : 0); x.scale(up ? 1 : -1, up ? -1 : 1); x.drawImage(src, 0, 0); return cv.toDataURL('image/png'); };
  for (const key in q.art) { const L = q.art[key]; if (!L.mesh.visible || blankCv(L.cv)) continue; const k2 = key[0] === '0' ? (key[1] === '+' ? '0-' : '0+') : key, up = key === 'w';      /* on a dowel's round the length runs up the picture, on every flat face across it */
    paintBack(r, k2, { d: flip(L.cv, up), ro: L.mesh.material.roughness, c: L.cut && !blankCv(L.cut) ? flip(L.cut, up) : undefined }); }
  return r;
}
