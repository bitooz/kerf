// Kerf · Parts on the bench: paint and carving, making and moving them, pointing at them.
'use strict';
/* ---------- paint and carving live in a thin layer on each face that has been worked */
function artLayer(p, ax, sg, make) {
  const round = p.st.kind === 'round', key = round && ax !== 0 ? 'w' : ax + (sg > 0 ? '+' : '-'); let L = p.art[key]; if (L || make === false) return L || null;
  if (ax === 0 && (sg > 0 ? p.skR : p.skL)) return null;                                  // a mitred end is left alone
  const du = key === 'w' ? 2 * Math.PI * p.st.r : ax === 0 ? p.hz * 2 : p.hx * 2, dv = key === 'w' ? p.L : ax === 1 ? p.hz * 2 : p.hy * 2;
  const ppc = clamp(Math.min(2048 / Math.max(du, dv), Math.sqrt(1.5e6 / (du * dv))), 6, 40), cv = document.createElement('canvas'); cv.width = Math.max(8, Math.round(du * ppc)); cv.height = Math.max(8, Math.round(dv * ppc));
  const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  if (key !== 'w') { if (ax === 1) mesh.rotation.x = -sg * Math.PI / 2; else if (ax === 2) mesh.rotation.y = sg > 0 ? 0 : Math.PI; else mesh.rotation.y = sg * Math.PI / 2; }
  L = p.art[key] = { key, ax, sg, du, dv, ppc, cv, ctx: cv.getContext('2d'), tex, mesh }; p.mesh.add(mesh); fitLayer(p, L); return L;
}
function fitLayer(p, L) {                                    // size the layer to the flat of its face, pulled in where a corner has been rounded
  const m = L.mesh, h = [p.hx, p.hy, p.hz]; m.geometry.dispose(); m.visible = true;
  if (p.skin && L.key !== 'w') {                              // a part that has been cut into: the layer covers only what is left of the face
    const pl = p.spl[L.ax * 2 + (L.sg > 0 ? 0 : 1)], ex = V3(1, 0, 0).applyEuler(m.rotation), ey = V3(0, 1, 0).applyEuler(m.rotation), pos = [], uv = [], put = v => { const x = v[0] * ex.x + v[1] * ex.y + v[2] * ex.z, y = v[0] * ey.x + v[1] * ey.y + v[2] * ey.z; pos.push(x, y, 0); uv.push(x / L.du + 0.5, y / L.dv + 0.5); };
    for (const q of p.skin) if (q.pl === pl) for (let i = 1; i < q.v.length - 1; i++) { put(q.v[0]); put(q.v[i]); put(q.v[i + 1]); }
    m.position.set(0, 0, 0); m.position.setComponent(L.ax, L.sg * (h[L.ax] + 0.008)); if (!pos.length) { m.geometry = new THREE.PlaneGeometry(0.01, 0.01); m.visible = false; return; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); m.geometry = g; return;
  }
  if (L.key === 'w') { const g = new THREE.CylinderGeometry(p.st.r + 0.008, p.st.r + 0.008, p.L, 40, 1, true); g.rotateZ(-Math.PI / 2); m.geometry = g; return; }
  if (p.st.kind === 'round') { m.geometry = new THREE.CircleGeometry(p.st.r, 32); m.position.set(L.sg * (p.hx + 0.008), 0, 0); return; }
  const ey = V3(0, 1, 0).applyEuler(m.rotation), er = p.er, rad = (sy, sz) => er[sy > 0 ? (sz > 0 ? 0 : 1) : (sz > 0 ? 3 : 2)]; let x0 = -L.du / 2, x1 = L.du / 2, y0 = -L.dv / 2, y1 = L.dv / 2;
  if (L.ax === 1) { const s = ey.z > 0 ? 1 : -1; y1 -= rad(L.sg, s); y0 += rad(L.sg, -s); } else if (L.ax === 2) { const s = ey.y > 0 ? 1 : -1; y1 -= rad(s, L.sg); y0 += rad(-s, L.sg); } else { const mx = Math.max(er[0], er[1], er[2], er[3]); x0 += mx; x1 -= mx; y0 += mx; y1 -= mx; }
  if (x1 - x0 < 0.05 || y1 - y0 < 0.05) { m.geometry = new THREE.PlaneGeometry(0.01, 0.01); m.visible = false; return; }
  const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0); const ps = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < ps.count; i++) uv.setXY(i, ps.getX(i) / L.du + 0.5, ps.getY(i) / L.dv + 0.5);
  m.geometry = g; m.position.set(0, 0, 0); m.position.setComponent(L.ax, L.sg * (h[L.ax] + 0.008));
}
function carryArt(p, q, c, keep) {                           // copy what was painted and carved onto the part that replaces p
  for (const key in p.art) { const A = p.art[key]; if (keep && !keep(A.ax, A.sg)) continue; const B = artLayer(q, A.ax, A.sg); if (!B) continue; const k = B.ppc / A.ppc;
    const put = key === 'w' ? (ctx, img) => ctx.drawImage(img, 0, (q.hx + c[0] - p.hx) * B.ppc, B.cv.width, A.cv.height * k)
      : (ex => (ctx, img) => ctx.drawImage(img, ex[0], ex[1], A.cv.width * k, A.cv.height * k))((() => { const ex = V3(1, 0, 0).applyEuler(B.mesh.rotation), ey = V3(0, 1, 0).applyEuler(B.mesh.rotation), cv = V3(c[0], c[1], c[2]); return [(B.du / 2 - A.du / 2 - cv.dot(ex)) * B.ppc, (B.dv / 2 - A.dv / 2 + cv.dot(ey)) * B.ppc]; })());
    put(B.ctx, A.cv); if (A.cut) put(cutOf(B), A.cut); B.tex.needsUpdate = true; }
}
function artAt(p, pk, make) {                                // the layer under the pointer and the spot on its canvas
  const f = faceOf(pk), L = artLayer(p, f.ax, f.sg, make); if (!L || !L.mesh.visible) return null; L.mesh.updateMatrixWorld(); const h = ray.intersectObject(L.mesh, false)[0];      // a layer made this moment has not been placed by a frame yet if (!h || !h.uv) return null;
  return { L, x: h.uv.x * L.cv.width, y: (1 - h.uv.y) * L.cv.height };
}
function drawSeg(L, t, x0, y0, x1, y1, spd) {
  const c = L.ctx, w = Math.max(1, t.sizes[sizeI(t)] * L.ppc), line = (dx, dy) => { c.beginPath(); c.moveTo(x0 + (dx || 0), y0 + (dy || 0)); c.lineTo(x1 + (dx || 0) + 0.01, y1 + (dy || 0)); c.stroke(); };
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.shadowBlur = 0; c.lineCap = c.lineJoin = 'round'; c.lineWidth = w; c.strokeStyle = SB.col;
  if (t.id === 'hake') { c.globalAlpha = 0.2; c.lineCap = 'butt'; line(); }
  else if (t.id === 'maobi') { const k = clamp(1.3 - spd / 900, 0.16, 1); L.bw = lerp(L.bw || w * k, w * k, 0.35); c.lineWidth = Math.max(1, L.bw); c.shadowColor = SB.col; c.shadowBlur = 1.5; line(); }
  else if (t.kind === 'paint') line();
  else { c.shadowColor = 'rgba(96,48,12,.9)'; c.shadowBlur = w * 1.3; c.strokeStyle = 'rgba(48,24,8,.92)'; line(); }
  c.shadowBlur = 0; c.globalAlpha = 1; L.tex.needsUpdate = true;
}
/* A cut is not ink. It is drawn in the colours of the freshly cut wood: one wall in shadow, one catching the light, a crease between.
   It is also kept on a canvas of its own (L.cut), so that sanding can take paint off the surface and leave the groove standing. */
const CUTS = { vtool: 1, maruto: 1, kedao: 1 }, CUTCOL = {};
function cutCols(sp) {
  if (CUTCOL[sp]) return CUTCOL[sp]; const S = SPECIES[sp], b = [1, 3, 5].map(i => parseInt(S.base.slice(i, i + 2), 16)), d = S.dark.split(',').map(Number);
  const mix = (a, c, k, m) => 'rgb(' + a.map((v, i) => Math.round(clamp((v + (c[i] - v) * k) * m, 0, 255))).join(',') + ')';
  return CUTCOL[sp] = { mid: mix(b, d, 0.3, 0.9), shade: mix(b, d, 0.8, 0.66), lit: mix(b, [255, 255, 255], 0.4, 1), crease: mix(d, d, 0, 0.42) };
}
function cutOf(L) { if (!L.cut) { L.cut = document.createElement('canvas'); L.cut.width = L.cv.width; L.cut.height = L.cv.height; L.cutx = L.cut.getContext('2d'); } return L.cutx; }
function groove(L, t, run, sp) {                             // the whole run is redrawn as one line each time, so there are no knots where the pieces of a stroke meet
  const w = Math.max(1.5, t.sizes[sizeI(t)] * L.ppc), C = cutCols(sp), P = run.pts, n = P.length;
  for (const c of [L.ctx, cutOf(L)]) {
    const pass = (col, lw, o) => { if (n < 2) return; c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(P[0].x + o, P[0].y + o); for (let i = 1; i < n; i++) c.lineTo(P[i].x + o, P[i].y + o); c.stroke(); };
    const ends = (col, r) => { c.fillStyle = col; for (const q of run.head ? [P[0], P[n - 1]] : [P[n - 1]]) { c.beginPath(); c.arc(q.x, q.y, r, 0, 6.2832); c.fill(); } };
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.shadowBlur = 0; c.lineCap = 'butt'; c.lineJoin = 'round';
    if (t.id === 'kedao') { const fine = w < 3; ends(fine ? C.crease : C.shade, w / 2); pass(fine ? C.crease : C.shade, w, 0); if (!fine) pass(C.crease, Math.max(1, w * 0.45), -w * 0.14); }
    else if (t.id === 'maruto') { ends(C.mid, w / 2); pass(C.mid, w, 0); pass(C.shade, w * 0.36, -w * 0.3); pass(C.lit, w * 0.3, w * 0.31); }
    else { ends(C.mid, w / 2); pass(C.mid, w, 0); pass(C.shade, w * 0.47, -w * 0.24); pass(C.lit, w * 0.47, w * 0.24); pass(C.crease, Math.max(1, w * 0.13), 0); }
  }
  L.tex.needsUpdate = true;
}
function strokeAt(pk, spd) {
  const st = SB.stroke, a = pk && pk.object.userData.p === st.p ? artAt(st.p, pk) : null; if (!a) { st.last = null; return; }
  const l = st.last, far = l && (l.L !== a.L || (a.L.key === 'w' && Math.abs(a.x - l.x) > a.L.cv.width / 2)); if (!l || far) a.L.bw = 0;
  if (CUTS[st.t.id]) {
    if (!l || far) st.run = { pts: [], head: true };
    const R = st.run, q = R.pts[R.pts.length - 1]; if (q && Math.hypot(a.x - q.x, a.y - q.y) < 1.2) return;
    R.pts.push({ x: a.x, y: a.y }); groove(a.L, st.t, R, st.p.sp); if (R.pts.length > 360) st.run = { pts: R.pts.slice(-2), head: false };
  } else drawSeg(a.L, st.t, l && !far ? l.x : a.x, l && !far ? l.y : a.y, a.x, a.y, spd);
  st.last = a;
}
/* Letters are cut into the wood, so they have to lie on it: the line of them, as long and as tall as it comes out, inside the face where it is cut, on wood that is there
   (an 18 mm edge takes small letters only, a disc's face no further than its rim, a notch none across its gap). */
function letterFit(p, a, w, h) {
  const L = a.L, m = L.mesh, hh = [p.hx, p.hy, p.hz], P = V3(0, 0, 0);
  for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0], [0, 0]]) { const x = a.x + dx * w / 2, y = a.y + dy * h / 2;
    if (y < 0 || y > L.cv.height || (L.key !== 'w' && (x < 0 || x > L.cv.width))) return false; if (L.key === 'w') continue;      // round a dowel's side the line wraps; only its length bounds it
    P.set((x / L.cv.width - 0.5) * L.du, (0.5 - y / L.cv.height) * L.dv, 0).applyEuler(m.rotation).setComponent(L.ax, L.sg * (hh[L.ax] - 0.04)); if (!inPart(p, p.mesh.localToWorld(P.clone()))) return false; }
  return L.key !== 'w' || w / L.ppc < Math.PI * p.st.r;      // no more than half way round it, where it can be seen and reached
}
function inscribe(p, pk, t) {
  const a = artAt(p, pk); if (!a || !SB.text.trim()) return; const c = a.L.ctx, h = t.sizes[sizeI(t)] * a.L.ppc; c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.shadowBlur = 0;
  c.font = '600 ' + h + 'px "Zilla Slab","Noto Serif CJK SC","Songti SC","Hiragino Mincho ProN","Yu Mincho",serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const tw = c.measureText(SB.text).width; if (!letterFit(p, a, tw, h)) { toast('The words would be ' + cm2(tw / a.L.ppc) + ' cm long and ' + cm2(t.sizes[sizeI(t)]) + ' cm tall, which doesn\'t fit here. Press\u00a0[ for smaller letters, use fewer words, or pick a wider face.'); return; }
  const C = cutCols(p.sp), font = c.font; for (const k of [c, cutOf(a.L)]) { k.globalCompositeOperation = 'source-over'; k.globalAlpha = 1; k.shadowBlur = 0; k.font = font; k.textAlign = 'center'; k.textBaseline = 'middle';
    k.fillStyle = C.lit; k.fillText(SB.text, a.x + h * 0.05, a.y + h * 0.05); k.fillStyle = C.crease; k.fillText(SB.text, a.x - h * 0.02, a.y - h * 0.02); k.fillStyle = C.shade; k.fillText(SB.text, a.x, a.y); }
  a.L.tex.needsUpdate = true; scratch();
}
function faceFinish(p, pk) {                                  // one face only
  const f = faceOf(pk), L = artLayer(p, f.ax, f.sg); if (!L) return; const fin = FINS[SB.fin], c = L.ctx; c.globalCompositeOperation = 'source-over'; c.shadowBlur = 0; c.clearRect(0, 0, L.cv.width, L.cv.height);
  if (SB.fin !== 'bare') { c.globalAlpha = fin[3] ? 1 : 0.5; c.fillStyle = '#' + fin[1].toString(16).padStart(6, '0'); c.fillRect(0, 0, L.cv.width, L.cv.height); c.globalAlpha = 1; } if (L.cut) c.drawImage(L.cut, 0, 0); L.mesh.material.roughness = fin[2]; L.tex.needsUpdate = true; scratch();
}
function rubOff(p, pk, r) {                                  // paint and scorch sit on the surface and go quickly; a groove only wears down as the wood around it does
  const a = artAt(p, pk, false); if (!a) return; const L = a.L, R = r * L.ppc;
  const wipe = (c, al) => { c.globalCompositeOperation = 'destination-out'; c.globalAlpha = al; c.beginPath(); c.arc(a.x, a.y, R, 0, 6.2832); c.fill(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; };
  wipe(L.ctx, 0.5);
  if (L.cut) { if (Math.random() < 0.06) wipe(L.cutx, 0.06); const c = L.ctx, x = Math.max(0, Math.floor(a.x - R)), y = Math.max(0, Math.floor(a.y - R)), w = Math.min(L.cv.width, Math.ceil(a.x + R)) - x, h = Math.min(L.cv.height, Math.ceil(a.y + R)) - y;
    if (w > 0 && h > 0) { c.save(); c.beginPath(); c.arc(a.x, a.y, R, 0, 6.2832); c.clip(); c.drawImage(L.cut, x, y, w, h, x, y, w, h); c.restore(); } }
  L.tex.needsUpdate = true;
}

/* ---------- parts */
const spMats = key => MATS[key] || (MATS[key] = woodMat(SPECIES[key], 7));
try {                                                        // the popups are panelled in the game's own walnut
  const board = key => { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; c.getContext('2d').drawImage(spMats(key).long.map.image, 0, 0, 1024, 256); return 'url(' + c.toDataURL('image/jpeg', 0.82) + ')'; };
  document.documentElement.style.setProperty('--walnut', board('walnut'));
} catch (e) {}
function applyLook(p) {
  const f = FINS[p.fin], c = C(f[1]); if (!f[3]) c.multiplyScalar(1 - p.rough * 0.16);
  p.long.color.copy(c); p.end.color.copy(c).multiplyScalar(0.86); p.long.roughness = p.end.roughness = f[2];
  const m = spMats(p.sp), lm = f[3] ? null : m.long.map; if (p.long.map !== lm) { p.long.map = lm; p.end.map = f[3] ? null : m.end.map; p.long.needsUpdate = p.end.needsUpdate = true; }
}
function touch(p) {
  const m = p.mesh; m.updateMatrixWorld(); const e = m.matrixWorld.elements, x = p.ext, y = p.hy, z = p.hz, c = m.position;
  const ex = Math.abs(e[0]) * x + Math.abs(e[4]) * y + Math.abs(e[8]) * z, ey = Math.abs(e[1]) * x + Math.abs(e[5]) * y + Math.abs(e[9]) * z, ez = Math.abs(e[2]) * x + Math.abs(e[6]) * y + Math.abs(e[10]) * z;
  p.box.min.set(c.x - ex, c.y - ey, c.z - ez); p.box.max.set(c.x + ex, c.y + ey, c.z + ez);
}
function newPiece(o) {
  const st = o.st, box = st.kind === 'box', skL = o.skL || 0, skR = o.skR || 0;
  const er = (o.er || [0, 0, 0, 0]).slice(); for (let i = 0; i < 4; i++) er[i] = box ? Math.max(0, Math.min(er[i], st.w - er[i ^ 1], st.t - er[3 - i])) : 0;   // two rounded corners cannot overlap on a face
  const base = spMats(o.sp), long = base.long.clone(), end = base.end.clone(), id = ++SB.n, hz = box ? st.w / 2 : st.r;
  const p = { id, st, sp: o.sp, L: o.L, off: o.off || 0, skL, skR, hx: o.L / 2, hy: box ? st.t / 2 : st.r, hz, ext: o.L / 2 + Math.max(Math.abs(Math.tan(skL)), Math.abs(Math.tan(skR))) * hz,
    mesh: null, long, end, grp: id, er, art: {}, holes: [], marks: [], cuts: o.cuts || [], nails: [], uo: o.uo ? o.uo.slice() : [0, 0], rough: o.rough == null ? 0.6 : o.rough, fin: o.fin || 'bare', float: false, box: new THREE.Box3() };
  const mesh = p.mesh = new THREE.Mesh(build(p), box ? [end, end, long, long, long, long] : [long, end, end]);
  mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); mesh.userData.p = p; shaded(p); SB.pieces.push(p); SB.meshes.push(mesh); applyLook(p); touch(p); return p;
}
function removePiece(p) { if (rule.parent === p.mesh) { scene.add(rule); rule.visible = false; } for (const k in p.art) { const L = p.art[k]; L.tex.dispose(); L.mesh.material.dispose(); L.mesh.geometry.dispose(); } scene.remove(p.mesh); p.mesh.geometry.dispose(); p.long.dispose(); p.end.dispose(); p.gone = true; GLUE.dirty = true; SB.pieces.splice(SB.pieces.indexOf(p), 1); SB.meshes.splice(SB.meshes.indexOf(p.mesh), 1); if (SB.sel === p) SB.sel = null; }
const groupOf = p => SB.pieces.filter(q => q.grp === p.grp);
const loose = p => !SB.pieces.some(q => q !== p && q.grp === p.grp);
function gbox(ps) { B1.makeEmpty(); for (const p of ps) B1.union(p.box); return B1; }
function moveGroup(ps, dx, dy, dz) { for (const p of ps) { p.mesh.position.x += dx; p.mesh.position.y += dy; p.mesh.position.z += dz; touch(p); } }
function rotateGroup(ps, axis, ang) { const c = gbox(ps).getCenter(V3(0, 0, 0)), q = new THREE.Quaternion().setFromAxisAngle(axis, ang); for (const p of ps) { p.mesh.position.sub(c).applyQuaternion(q).add(c); p.mesh.quaternion.premultiply(q); touch(p); } }

/* ---------- solid parts: they stop against each other, and fall until something holds them */
const OA = [V3(0, 0, 0), V3(0, 0, 0), V3(0, 0, 0)], OB = [V3(0, 0, 0), V3(0, 0, 0), V3(0, 0, 0)], OD = V3(0, 0, 0), OL = V3(0, 0, 0);
function obbHit(a, b, eps) {                                 // do two parts overlap by more than eps? A negative eps asks whether they come within that distance
  const ma = a.mesh.matrixWorld, mb = b.mesh.matrixWorld, ea = [a.ext, a.hy, a.hz], eb = [b.ext, b.hy, b.hz];
  for (let i = 0; i < 3; i++) { OA[i].setFromMatrixColumn(ma, i); OB[i].setFromMatrixColumn(mb, i); } OD.subVectors(b.mesh.position, a.mesh.position);
  const apart = L => { const n = L.length(); if (n < 1e-4) return false; let r = 0; for (let i = 0; i < 3; i++) r += ea[i] * Math.abs(OA[i].dot(L)) + eb[i] * Math.abs(OB[i].dot(L)); return Math.abs(OD.dot(L)) > r - eps * n; };
  for (let i = 0; i < 3; i++) if (apart(OA[i]) || apart(OB[i])) return false;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (apart(OL.crossVectors(OA[i], OB[j]))) return false;
  return true;
}
function inHole(d, q) {                                      // is dowel d sitting in a hole of part q that fits it, and no deeper than the hole?
  if (d.st.kind !== 'round' || !q.holes.length) return false; const a = VC.set(1, 0, 0).applyQuaternion(d.mesh.quaternion);
  for (const h of q.holes) {
    if (Math.abs(h.d - d.st.r * 2) > 0.11) continue; const dot = a.dot(VD.copy(AXV[h.ax]).multiplyScalar(h.sg).applyQuaternion(q.mesh.quaternion)); if (Math.abs(dot) < 0.995) continue;
    const rel = q.mesh.localToWorld(VE.set(h.p[0], h.p[1], h.p[2])).sub(d.mesh.position), ax = rel.dot(a); if (rel.addScaledVector(a, -ax).length() > 0.12) continue;
    if (h.through || d.hx + (dot > 0 ? ax : -ax) <= h.depth + 0.06) return true;
  }
  return false;
}
const HM = new THREE.Matrix4();
const plain = p => !p.cells && p.st.kind === 'box' && !p.skL && !p.skR && !(p.er[0] > 0.01 || p.er[1] > 0.01 || p.er[2] > 0.01 || p.er[3] > 0.01);   // a square-ended, square-cornered board no tool has touched: its box is its shape
function solidHit(a, b, eps) {                               // the same question asked of the real shapes: a tenon may be inside a mortise without touching it, a peg inside its hole
  if (!obbHit(a, b, eps)) return false; if (plain(a) && plain(b)) return true;
  HM.copy(a.mesh.matrixWorld).invert().multiply(b.mesh.matrixWorld); return cellsHit(partCells(a), partCells(b), HM.elements, eps);
}
function hits(ps, cand) { const g = ps[0].grp; for (const q of cand || SB.pieces) { if (q.grp === g) continue; for (const p of ps) if (solidHit(p, q, EPS)) return true; } return false; }
const NUDGE = []; for (const r of [0.002, 0.006, 0.02]) for (const n of [1, 2, 3]) for (let i = 0; i < 27; i++) { const d = [i % 3 - 1, (i / 3 | 0) % 3 - 1, (i / 9 | 0) - 1]; if (Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) === n) NUDGE.push(d.map(v => v * r)); }
NUDGE.sort((a, b) => Math.hypot(a[0], a[1], a[2]) - Math.hypot(b[0], b[1], b[2]) || b[1] - a[1]);
function unstick(ps, cand) {                                 // parts that only touch come back from a saved bench a hair inside each other, where the numbers were rounded. Up to 0.2 mm sets them apart. Says whether the piece is clear
  if (!hits(ps, cand)) return true;
  for (const d of NUDGE) { moveGroup(ps, d[0], d[1], d[2]); if (!hits(ps, cand)) return true; moveGroup(ps, -d[0], -d[1], -d[2]); }
  return false;
}
function sweep(ps, dx, dy, dz) {                             // move as far as the way is clear. Returns the share of the move that was made
  const dist = Math.hypot(dx, dy, dz); if (dist < 1e-6) return 1;
  const b = gbox(ps), sw = B2.copy(b), g = ps[0].grp, d = [dx, dy, dz]; sw.min.x += Math.min(0, dx) - 0.1; sw.min.y += Math.min(0, dy) - 0.1; sw.min.z += Math.min(0, dz) - 0.1; sw.max.x += Math.max(0, dx) + 0.1; sw.max.y += Math.max(0, dy) + 0.1; sw.max.z += Math.max(0, dz) + 0.1;
  const cand = SB.pieces.filter(q => q.grp !== g && q.box.intersectsBox(sw));
  if (!cand.length) { moveGroup(ps, dx, dy, dz); return 1; }
  if (!unstick(ps, cand)) { moveGroup(ps, dx, dy, dz); if (!hits(ps, cand)) return 1; moveGroup(ps, -dx, -dy, -dz); return 0; }   // really inside another part: it goes only to where it is clear of everything, never further through the wood
  let first = 1; const lo = [b.min.x, b.min.y, b.min.z], hi = [b.max.x, b.max.y, b.max.z];                 // how far it can go before its box so much as reaches the box of anything in the way: that far needs no looking at
  for (const q of cand) { const ql = [q.box.min.x, q.box.min.y, q.box.min.z], qh = [q.box.max.x, q.box.max.y, q.box.max.z]; let t = 0;
    for (let i = 0; i < 3 && t < first; i++) { const gap = d[i] > 0 ? ql[i] - hi[i] : lo[i] - qh[i]; if (hi[i] > ql[i] - 0.05 && lo[i] < qh[i] + 0.05) continue; t = Math.max(t, Math.abs(d[i]) > 1e-9 && gap > 0 ? (gap - 0.05) / Math.abs(d[i]) : Infinity); }
    if (t < first) first = t; }
  if (first >= 1) { moveGroup(ps, dx, dy, dz); return 1; }
  let thin = Infinity; for (const p of ps) thin = Math.min(thin, 2 * Math.min(p.ext, p.hy, p.hz));           // steps short enough that a thin leaf cannot step clean over another
  const step = clamp(thin * 0.75, 0.08, 0.4), n = Math.ceil(dist * (1 - Math.max(0, first)) / step), f0 = Math.max(0, first); let at = 0; const go = f => { moveGroup(ps, dx * (f - at), dy * (f - at), dz * (f - at)); at = f; }; go(f0);
  for (let i = 1; i <= n; i++) { const from = at, to = f0 + (1 - f0) * i / n; go(to); if (!hits(ps, cand)) continue;
    let lo2 = from, hi2 = to; for (let k = 0; k < 8; k++) { const mid = (lo2 + hi2) / 2; go(mid); if (hits(ps, cand)) hi2 = mid; else lo2 = mid; } go(lo2); return lo2; }
  return 1;
}
function fall(ps) { const y = gbox(ps).min.y; if (y > 1e-6) sweep(ps, 0, -y, 0); else if (y < 0) moveGroup(ps, 0, -y, 0); }
function settleAll() {                                       // everything that is not being held up drops, lowest first; and what then lies with its weight over nothing slips off and drops again
  let slipped = false;
  for (let pass = 0; pass < 4; pass++) { const seen = new Set(), gs = []; let moved = false; for (const p of SB.pieces) if (!seen.has(p.grp)) { seen.add(p.grp); const ps = groupOf(p); gs.push([gbox(ps).min.y, ps]); }
    gs.sort((a, b) => a[0] - b[0]); for (const g of gs) { const ps = g[1], m = ps[0].mesh.position; if (ps[0].float) continue; const x = m.x, y = m.y, z = m.z; if (comeToRest(ps)) slipped = true; if (Math.abs(m.x - x) + Math.abs(m.y - y) + Math.abs(m.z - z) > 1e-4) moved = true; }
    if (!moved) break; }
  if (slipped && toastT <= 0) toast('What had its weight over nothing has slipped off and come down.');
}
function stepUp(ps, mx, mz) {                                // hop onto a low obstacle, as a hand would
  const b = gbox(ps), g = ps[0].grp, y0 = b.min.y; let up = 0;
  for (const q of SB.pieces) { const c = q.box; if (q.grp !== g && c.max.y > y0 + 0.02 && c.max.y <= y0 + STEP && b.min.x + mx < c.max.x + 0.5 && b.max.x + mx > c.min.x - 0.5 && b.min.z + mz < c.max.z + 0.5 && b.max.z + mz > c.min.z - 0.5) up = Math.max(up, c.max.y - y0); }
  if (!up) return; if (sweep(ps, 0, up + 0.002, 0) < 1) { moveGroup(ps, 0, y0 - gbox(ps).min.y, 0); return; }   /* pegged, or under something: it does not hop */
  moveGroup(ps, mx, 0, mz); if (hits(ps)) moveGroup(ps, -mx, -up - 0.002, -mz);
}
function slide(ps, dx, dz) { for (const m of [[dx, 0], [0, dz]]) { if (!m[0] && !m[1]) continue; const f = sweep(ps, m[0], 0, m[1]); if (f < 1 && !ps[0].float) stepUp(ps, m[0] * (1 - f), m[1] * (1 - f)); } }
function snapGroup(ps, axes) {                               // line faces up with neighbouring parts
  const b = gbox(ps).clone(), g = ps[0].grp, best = [SNAP, SNAP, SNAP];
  for (const q of SB.pieces) { if (q.grp === g) continue; const c = q.box, near = [b.min.x < c.max.x + 1 && b.max.x > c.min.x - 1, b.min.y < c.max.y + 1 && b.max.y > c.min.y - 1, b.min.z < c.max.z + 1 && b.max.z > c.min.z - 1];
    for (let i = 0; i < 3; i++) { const k = 'xyz'[i]; if (axes.indexOf(k) < 0 || !near[(i + 1) % 3] || !near[(i + 2) % 3]) continue;
      for (const d of [c.min[k] - b.max[k], c.max[k] - b.min[k], c.min[k] - b.min[k], c.max[k] - b.max[k]]) if (Math.abs(d) < Math.abs(best[i])) best[i] = d; } }
  for (const p of ps) for (const q of SB.pieces) {              // the cheek of a tenon against the wall of a mortise: flat faces of cut parts that look at each other
    if (q.grp === g || (!p.cells && !q.cells) || !obbHit(p, q, -1)) continue; const A = worldFaces(p), B = worldFaces(q);
    for (const fa of A) { if (axes.indexOf('xyz'[fa.ax]) < 0) continue; const i = fa.ax, j = (i + 1) % 3, k = (i + 2) % 3;
      for (const fb of B) { if (fb.ax !== i || fb.sg === fa.sg || fa.lo[j] > fb.hi[j] + 2 || fa.hi[j] < fb.lo[j] - 2 || fa.lo[k] > fb.hi[k] + 2 || fa.hi[k] < fb.lo[k] - 2) continue;   /* near enough to be meant for each other: a tenon held over its mortise, not yet in it */ const d = fb.c - fa.c; if (Math.abs(d) < Math.abs(best[i])) best[i] = d; } } }
  for (let i = 0; i < 3; i++) if (Math.abs(best[i]) < SNAP && Math.abs(best[i]) > 1e-6) sweep(ps, i === 0 ? best[0] : 0, i === 1 ? best[1] : 0, i === 2 ? best[2] : 0);
}
function snapFaces(p) {                                      // the flat faces of a part, each with the box of everything that lies in it
  if (p.sf) return p.sf; const by = new Map();
  for (const q of partSkin(p)) { if (q.pl.sm) continue; let m = by.get(q.pl); if (!m) by.set(q.pl, m = {}); let f = m[q.s]; if (!f) f = m[q.s] = { n: q.n, at: q.v[0], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
    for (const v of q.v) for (let i = 0; i < 3; i++) { if (v[i] < f.lo[i]) f.lo[i] = v[i]; if (v[i] > f.hi[i]) f.hi[i] = v[i]; } }
  const out = []; for (const m of by.values()) for (const s in m) out.push(m[s]); return p.sf = out;
}
function worldFaces(p) {                                     // those of them that face straight along the bench, across it, or up and down, as they stand now
  const out = [], m = p.mesh.matrixWorld;
  for (const f of snapFaces(p)) { const n = VA.set(f.n[0], f.n[1], f.n[2]).applyQuaternion(p.mesh.quaternion), ax = Math.abs(n.x) > 0.9995 ? 0 : Math.abs(n.y) > 0.9995 ? 1 : Math.abs(n.z) > 0.9995 ? 2 : -1; if (ax < 0) continue;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let k = 0; k < 8; k++) { VB.set(k & 1 ? f.hi[0] : f.lo[0], k & 2 ? f.hi[1] : f.lo[1], k & 4 ? f.hi[2] : f.lo[2]).applyMatrix4(m); const w = [VB.x, VB.y, VB.z]; for (let i = 0; i < 3; i++) { if (w[i] < lo[i]) lo[i] = w[i]; if (w[i] > hi[i]) hi[i] = w[i]; } }
    out.push({ ax, sg: n.getComponent(ax) > 0 ? 1 : -1, c: VB.set(f.at[0], f.at[1], f.at[2]).applyMatrix4(m).getComponent(ax), lo, hi }); }
  return out;
}
function dowelSnap(p, ps, dr, mx, mz) {                      // seat a dowel in a hole of its own size. mx, mz: how far the hand has just moved. A dowel being pulled out along its hole is let go
  if (p.st.kind !== 'round') return false; const a = V3(1, 0, 0).applyQuaternion(p.mesh.quaternion), c = p.mesh.position;
  for (const q of SB.pieces) { if (q.grp === p.grp) continue; for (const h of q.holes) {
    if (Math.abs(h.d - p.st.r * 2) > 0.11 || h.depth < 0.2) continue;
    const n = V3(0, 0, 0).copy(AXV[h.ax]).multiplyScalar(h.sg).applyQuaternion(q.mesh.quaternion), dot = a.dot(n); if (Math.abs(dot) < 0.995) continue;
    const rel = q.mesh.localToWorld(V3(h.p[0], h.p[1], h.p[2])).sub(c), ax = rel.dot(a), lat = rel.addScaledVector(a, -ax); if (lat.length() > p.st.r + 2.5) continue;   /* held by its middle, a standing leg's foot is a few cm from where the pointer is: the hole finds it from that far */
    const end = dot > 0 ? -p.hx : p.hx, bottom = ax - h.depth * dot, shift = h.through ? 0 : bottom - end, ins = p.hx + ax * dot;   /* ins: how far the dowel's end is inside the mouth of the hole */
    if (h.through ? ins < -6 || ins > [q.hx, q.hy, q.hz][h.ax] * 2 + p.hx * 2 + 6 : Math.abs(shift) > 6) { if (dr && dr.acc) dr.acc.delete(h); continue; }
    if (dr) { const m = dr.acc || (dr.acc = new Map()), got = m.get(h) || 0; if (got < 0) continue; const acc = Math.max(0, got + n.x * mx + n.z * mz); m.set(h, ins > 0.05 && acc > 0.3 ? -1 : acc); if (m.get(h) < 0) continue; }   /* the hand has drawn back 3 mm along this hole: it is taking the dowel out, and the hole lets go until the dowel is well clear */
    const v = [lat.x + a.x * shift, lat.y + a.y * shift, lat.z + a.z * shift]; moveGroup(ps, v[0], v[1], v[2]); if (hits(ps)) { moveGroup(ps, -v[0], -v[1], -v[2]); continue; }   /* what is joined to the dowel would end up in the wood: it is not seated */
    for (const r of ps) r.float = true; return true; } }
  return false;
}
function flushAt(d, pt) {                                    // a dowel standing proud of the face its hole is in: where a saw laid on that face cuts it. Of two proud ends, the one pointed at
  if (d.st.kind !== 'round') return null; const a = V3(1, 0, 0).applyQuaternion(d.mesh.quaternion), side = [null, null];
  for (const q of SB.pieces) { if (q === d || q.st.kind !== 'box') continue; for (const h of q.holes) {
    if (Math.abs(h.d - d.st.r * 2) > 0.11 || h.depth < 0.2) continue; const dot = a.dot(V3(0, 0, 0).copy(AXV[h.ax]).multiplyScalar(h.sg).applyQuaternion(q.mesh.quaternion)); if (Math.abs(dot) < 0.995) continue;
    const rel = q.mesh.localToWorld(V3(h.p[0], h.p[1], h.p[2])).sub(d.mesh.position), ax = rel.dot(a), sc = -ax * dot, T = [q.hx, q.hy, q.hz][h.ax] * 2; if (rel.addScaledVector(a, -ax).length() > 0.13) continue;
    const put = (sg, proud, inside) => { const i = sg > 0 ? 1 : 0; if (proud > 0.05 && inside > 0.05 && (!side[i] || proud < side[i].proud)) side[i] = { q, proud, sg }; };
    put(dot > 0 ? 1 : -1, sc + d.hx, d.hx - sc); if (h.through) put(dot > 0 ? -1 : 1, d.hx - sc - T, sc + d.hx + T); } }   /* the face the hole opens in, and the face it comes out of */
  const lx = d.mesh.worldToLocal(V3(pt.x, pt.y, pt.z)).x, f = side[0] && side[1] ? side[lx > 0 ? 1 : 0] : side[0] || side[1]; return f || null;
}
function dowelIn(p) {                                         // the part in whose hole this dowel stands, with some of its length inside: or null
  if (p.st.kind !== 'round') return false; const a = V3(1, 0, 0).applyQuaternion(p.mesh.quaternion);
  for (const q of SB.pieces) { if (q.grp === p.grp || !inHole(p, q)) continue; for (const h of q.holes) {
    const dot = a.dot(V3(0, 0, 0).copy(AXV[h.ax]).multiplyScalar(h.sg).applyQuaternion(q.mesh.quaternion)); if (Math.abs(dot) < 0.995) continue;
    const rel = q.mesh.localToWorld(V3(h.p[0], h.p[1], h.p[2])).sub(p.mesh.position), ax = rel.dot(a), ins = p.hx + ax * dot; if (rel.addScaledVector(a, -ax).length() > 0.13) continue;
    if (ins > 0.05 && ins < (h.through ? [q.hx, q.hy, q.hz][h.ax] * 2 : h.depth) + p.hx * 2) return q; } }
  return null;
}
function drawTo(d) {                                          // a peg that is in one part and comes to the next draws that part onto its own line, as a peg does: a hole up to 1.5 mm off is pulled true, if the part is free to give
  const an = dowelIn(d); if (!an) return; const a = V3(1, 0, 0).applyQuaternion(d.mesh.quaternion);
  for (const q of SB.pieces) { if (q === d || q === an || q.st.kind !== 'box') continue; for (const h of q.holes) {
    if (Math.abs(h.d - d.st.r * 2) > 0.11 || h.depth < 0.2) continue; const dot = a.dot(V3(0, 0, 0).copy(AXV[h.ax]).multiplyScalar(h.sg).applyQuaternion(q.mesh.quaternion)); if (Math.abs(dot) < 0.995) continue;
    const rel = q.mesh.localToWorld(V3(h.p[0], h.p[1], h.p[2])).sub(d.mesh.position), ax = rel.dot(a), lat = rel.addScaledVector(a, -ax), L = lat.length(), ins = d.hx + ax * dot, deep = h.through ? [q.hx, q.hy, q.hz][h.ax] * 2 : h.depth;
    if (L < 0.004 || L > 0.15 || ins < -1.5 || ins > deep + d.hx * 2 + 1.5) continue;                       // true already; too far off to be drawn; or not a hole the peg is at, or about to reach
    const ps = q.grp === an.grp || q.grp === d.grp ? [q] : groupOf(q); moveGroup(ps, -lat.x, -lat.y, -lat.z); if (hits(ps, SB.pieces.filter(r => r !== d))) moveGroup(ps, lat.x, lat.y, lat.z); } }
}
function holeSnap(ps) {                                      // a part with holes brought to pegs that stand ready for them: it is set on their line, as the hand feels a hole find its peg
  const g = ps[0].grp;
  for (const b of ps) { if (b.st.kind !== 'box') continue; for (const h of b.holes) { if (h.depth < 0.2) continue; const n = V3(0, 0, 0).copy(AXV[h.ax]).multiplyScalar(h.sg).applyQuaternion(b.mesh.quaternion), S = b.mesh.localToWorld(V3(h.p[0], h.p[1], h.p[2]));
    for (const d of SB.pieces) { if (d.grp === g || d.st.kind !== 'round' || Math.abs(h.d - d.st.r * 2) > 0.11) continue; const a = VA.set(1, 0, 0).applyQuaternion(d.mesh.quaternion), dot = a.dot(n); if (Math.abs(dot) < 0.995) continue;
      const rel = VB.copy(S).sub(d.mesh.position), ax = rel.dot(a), lat = rel.addScaledVector(a, -ax), L = lat.length(), ins = d.hx + ax * dot, deep = h.through ? [b.hx, b.hy, b.hz][h.ax] * 2 : h.depth;
      if (L < 0.004 || L > 1.3 || Math.abs(lat.y) > 0.02 || ins < -6 || ins > deep + d.hx * 2) continue; const v = [lat.x, lat.y, lat.z];
      moveGroup(ps, -v[0], -v[1], -v[2]); if (hits(ps)) { moveGroup(ps, v[0], v[1], v[2]); continue; } return true; } } }
  return false;
}
function truePegs() {                                         // a bench kept by an earlier version: its pegs hang up to 1.2 mm low in their holes, and the parts they pin sit as far off again. Each is put back on the line of its hole
  for (const d of SB.pieces) { if (d.st.kind !== 'round') continue; const a = V3(1, 0, 0).applyQuaternion(d.mesh.quaternion); let anchor = null;
    for (const q of SB.pieces) { if (q === d) continue; for (const h of q.holes) {
      if (Math.abs(h.d - d.st.r * 2) > 0.11 || h.depth < 0.2) continue; const dot = a.dot(V3(0, 0, 0).copy(AXV[h.ax]).multiplyScalar(h.sg).applyQuaternion(q.mesh.quaternion)); if (Math.abs(dot) < 0.995) continue;
      const rel = q.mesh.localToWorld(V3(h.p[0], h.p[1], h.p[2])).sub(d.mesh.position), ax = rel.dot(a), lat = rel.addScaledVector(a, -ax), L = lat.length(), ins = d.hx + ax * dot, deep = h.through ? [q.hx, q.hy, q.hz][h.ax] * 2 : h.depth;
      if (L > 0.3 || ins < 0.05 || ins > deep + d.hx * 2 - 0.05) continue;
      if (!anchor) { anchor = q; moveGroup([d], lat.x, lat.y, lat.z); const over = h.through ? 0 : ins - h.depth; if (over > 0 && over < 0.1) moveGroup([d], a.x * dot * over, a.y * dot * over, a.z * dot * over); }   /* and no deeper than a hole with a bottom */
      else if (L > 1e-4) { const ps = q.grp === anchor.grp || q.grp === d.grp ? [q] : groupOf(q); moveGroup(ps, -lat.x, -lat.y, -lat.z); if (hits(ps)) moveGroup(ps, lat.x, lat.y, lat.z); } } } }
}
function turn(ps, axis, ang) {
  const keep = () => ps.map(q => [q.mesh.position.clone(), q.mesh.quaternion.clone()]), back = s => ps.forEach((q, i) => { q.mesh.position.copy(s[i][0]); q.mesh.quaternion.copy(s[i][1]); touch(q); });
  const N = Math.max(1, Math.round(Math.abs(ang) / (Math.PI / 12)));   /* the turn is tried a little at a time: a tenon cannot swing out through the wall of its mortise */
  const turned = () => { const s = keep(); for (let i = 1; i <= N; i++) { back(s); rotateGroup(ps, axis, ang * i / N); const y = gbox(ps).min.y; if (y < 0) moveGroup(ps, 0, -y, 0); if (hits(ps)) { back(s); return false; } } return true; };
  unstick(ps); const save = keep(); if (turned()) { if (!ps[0].float) comeToRest(ps); return; }      // turned up on an edge, it lies down again unless something holds it
  back(save); if (ps[0].float) { toast('No room to turn it there.'); return; }
  for (let up = 0; up < 240; up += 2) {                      // as a hand would: lift it clear, turn it, set it down. What is pegged, or lies under something, cannot be lifted
    if (sweep(ps, 0, 2, 0) < 1) break; if (turned()) { fall(ps); return; } }
  back(save); toast(pegOf(ps) ? 'A peg holds it there. Slide it off the peg, or take the peg out, before turning it.' : 'It cannot be lifted clear to turn it: something holds it or lies on it.');
}
function pegOf(ps) {                                         // a dowel through one of these parts and through a part that is not one of them
  for (const d of SB.pieces) { if (d.st.kind !== 'round' || ps.includes(d)) continue; if (ps.some(p => inHole(d, p)) && SB.pieces.some(q => q !== d && !ps.includes(q) && inHole(d, q))) return d; }
  return null;
}
const MARK_V = 'varying vec3 vP; varying vec3 vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  MARK_F = 'uniform vec3 uH; uniform vec4 uR; uniform vec3 uM; uniform vec3 uC; uniform vec4 uS; uniform float uO; uniform float uT; varying vec3 vP; varying vec3 vN;\n' +
    'float cmp(vec3 v, float i) { return i < 0.5 ? v.x : i < 1.5 ? v.y : v.z; }\n' +
    'void main() {\n' +
    '  float ax = uM.z < 0.5 ? 0.0 : uM.z < 1.5 ? 2.0 : 1.0;\n' +      /* the axis the line is square to: across the part (x), or along it at a distance across (z) or at a height (y) */
    '  float d = abs(cmp(vP, ax) - (ax < 0.5 ? uT * vP.z : 0.0) - uM.x) * inversesqrt(1.0 + uT * uT), aa = max(fwidth(d), 1e-5), hw = max(uM.y, aa), a = clamp((hw - d) / aa + 0.5, 0.0, 1.0) * (hw > uM.y ? 0.75 : 1.0); if (a < 0.02) discard;\n' +      /* never thinner than two pixels on the screen, or a line seen from a step back is gone */
    '  vec3 q = abs(vP), n = abs(vN);\n' +
    '  if (cmp(n, ax) > 0.7) discard;\n' +      /* not on a surface that lies along the line\'s own plane */
    '  if (uS.z > 0.5) { float f = uS.z - 1.0, nn = cmp(vN, f) * uS.w, pp = cmp(vP, f) * uS.w, s = cmp(vP, 3.0 - ax - f);\n' +      /* a stroke of the pencil: on the face it was drawn on, from where it went down to where it was lifted */
    '    if (nn < (uO > 0.5 ? 0.35 : 0.9) || (uO < 0.5 && pp < cmp(uH, f) - 0.012) || s < min(uS.x, uS.y) - hw || s > max(uS.x, uS.y) + hw) discard; }\n' +
    '  else if (uO < 0.5) { float r = vP.y > 0.0 ? (vP.z > 0.0 ? uR.x : uR.y) : (vP.z > 0.0 ? uR.w : uR.z);\n' +      /* the line lies on the faces the stock had, and on an eased corner between them: not on wood laid bare by a cut */
    '    bool fy = n.y > 0.9 && q.y > uH.y - 0.012, fz = n.z > 0.9 && q.z > uH.z - 0.012, face = ax < 0.5 ? fy || fz : ax > 1.5 ? fy : fz;\n' +      /* across: on its faces and edges; at a distance across: on its faces; at a height: on its edges */
    '    if (!face && !(r > 0.01 && q.y > uH.y - r - 0.01 && q.z > uH.z - r - 0.01 && n.x < 0.3)) discard; }\n' +      /* uO: drawn on a part already sawn, on whatever surface it crossed then (a sawn face, a rounded rim) */
    '  gl_FragColor = vec4(uC, a);\n  #include <tonemapping_fragment>\n  #include <encodings_fragment>\n}';
function markMat(p, m) {                                     // pencil on wood: drawn on the part's own surface, so a line is cut away with the wood it was on
  return new THREE.ShaderMaterial({ vertexShader: MARK_V, fragmentShader: MARK_F, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, extensions: { derivatives: true },
    uniforms: { uH: { value: V3(p.hx, p.hy, p.hz) }, uR: { value: new THREE.Vector4(p.er[0], p.er[1], p.er[2], p.er[3]) }, uM: { value: V3(m.along ? m.z : m.x, m.w / 2, m.along ? (m.a === 1 ? 2 : 1) : 0) }, uS: { value: m.s ? new THREE.Vector4(m.s[0], m.s[1], m.f + 1, m.fs) : new THREE.Vector4(0, 0, 0, 0) }, uO: { value: m.oc ? 1 : 0 }, uT: { value: Math.tan(m.t || 0) }, uC: { value: graphite.color } } });
}
const MKV = V3(0, 0, 0);
function addMark(p, m) {
  const w = m.w || 0.07, round = p.st.kind !== 'box'; const k = { x: m.x || 0, z: m.z || 0, along: !!m.along, w, from: m.from === 1 || m.from === -1 ? m.from : 0, kind: m.kind === 1 && !round && !m.along ? 1 : 0, f: m.f === 2 ? 2 : m.f === 0 ? 0 : 1, fs: m.fs === -1 ? -1 : 1, lz: m.lz || 0, ld: m.ld === -1 ? -1 : 1, xo: !!m.xo && !round && !m.along, s: m.s && (!round || m.f === 0) && !(m.kind === 1) ? [m.s[0], m.s[1]] : null, a: m.along && m.a === 1 ? 1 : 2, oc: !!m.oc && !round, t: 0 };   /* t: a line across drawn at an angle on a wide face, in radians: it runs where x - tan(t)·z = x, crossing the middle at x */
  if (!k.along && !round && k.f === 1 && !k.kind && m.t) k.t = clamp(m.t, -0.8, 0.8);   /* s: a stroke of the pencil, from where to where across its face (f, fs); none, the line goes all the way round */   /* from: the end, or the edge, it was measured from, if it was. The rest: 08c-marks.js */
  k.x = clamp(k.x, -p.hx, p.hx); if (!(round && k.along && !k.s)) { const h = k.along && k.a === 1 ? p.hy : p.hz; k.z = clamp(k.z, -h, h); }      /* a: along the part at a distance across (2, z) or at a height (1, y); oc: drawn on a sawn surface */                // carried onto a part cut smaller, a line stays on it (as it is read back from a save)
  if (k.kind && Math.abs(k.lz) > latOf(p, k) + 0.05) return;                             // a crow's foot whose wood has been sawn away
  const mesh = round && k.along && !k.s ? roundLine(p, k) : round && !k.s ? new THREE.Mesh(new THREE.CylinderGeometry(p.hy + 0.012, p.hy + 0.012, w, 24, 1, true), graphite) : k.kind ? tickMesh(p, k) : new THREE.Mesh(p.mesh.geometry, markMat(p, k));      // on a dowel, a line along it is snapped at an angle round it, z (07f-round.js)
  if (round && k.along && !k.s) {} else if (round && !k.s) { mesh.rotation.z = Math.PI / 2; mesh.position.x = k.x; mesh.onBeforeRender = (r, sc, cam) => { mesh.scale.y = Math.max(1, 1.4 * mesh.getWorldPosition(MKV).distanceTo(cam.position) * Math.tan(cam.fov * Math.PI / 360) * 2 / window.innerHeight / w); }; }   /* a pixel and a half wide at the least */ else if (!k.kind) { mesh.renderOrder = 2; mesh.onBeforeRender = () => mesh.material.uniforms.uR.value.fromArray(p.er); if (k.xo && k.from) mesh.add(crossMesh(p, k)); }   /* a corner eased after the line was drawn still carries it */
  p.mesh.add(mesh); k.mesh = mesh; p.marks.push(k);
}
function holeDisc(p, h, exit) {
  const n = V3(0, 0, 0).copy(AXV[h.ax]).multiplyScalar(exit ? -h.sg : h.sg), m = new THREE.Mesh(new THREE.CircleGeometry(h.d / 2, 28), holeMat);
  m.quaternion.setFromUnitVectors(AXV[2], n); m.position.set(h.p[0], h.p[1], h.p[2]); if (exit) m.position.addScaledVector(n, [p.hx, p.hy, p.hz][h.ax] * 2); m.position.addScaledVector(n, 0.012); p.mesh.add(m); return m;
}
function addHole(p, h) { h.mesh = holeDisc(p, h, false); h.mesh.visible = h.depth > 0.04; if (h.through) h.exit = holeDisc(p, h, true); p.holes.push(h); }
function remake(p, o) {                                      // a new part standing where p stands, with p's holes and lines carried over. o.c is the new centre in p's own frame
  const c = o.c || [0, 0, 0], st = o.st || p.st, L = o.L == null ? p.L : o.L, nh = [L / 2, st.kind === 'box' ? st.t / 2 : st.r, st.kind === 'box' ? st.w / 2 : st.r];
  const q = newPiece({ st, sp: p.sp, L, off: o.off == null ? p.off + c[0] + p.hx - L / 2 : o.off, skL: o.skL == null ? p.skL : o.skL, skR: o.skR == null ? p.skR : o.skR, er: o.er || p.er, rough: p.rough, fin: p.fin,
    cuts: (o.cuts || p.cuts).map(k => shiftCut(k, c)).filter(k => cutNear(k, [nh[0] + Math.max(Math.abs(Math.tan(o.skL == null ? p.skL : o.skL)), Math.abs(Math.tan(o.skR == null ? p.skR : o.skR))) * nh[2], nh[1], nh[2]])), uo: [p.uo[0] + c[1] + p.hy - nh[1], p.uo[1] + c[2]] });
  q.mesh.quaternion.copy(p.mesh.quaternion); q.mesh.position.copy(p.mesh.localToWorld(V3(c[0], c[1], c[2]))); q.float = p.float; touch(q); const half = [q.hx, q.hy, q.hz];
  for (const h of p.holes) { if (o.keepH && !o.keepH(h)) continue; if ([0, 1, 2].some(i => i !== h.ax && Math.abs(h.p[i] - c[i]) > nh[i] + h.d / 2)) continue;
    const n = { ax: h.ax, sg: h.sg, p: [h.p[0] - c[0], h.p[1] - c[1], h.p[2] - c[2]], d: h.d, depth: h.depth - (o.shave ? o.shave(h) : 0), through: h.through }; n.p[n.ax] = n.sg * half[n.ax];
    if (n.through || n.depth >= half[n.ax] * 2 - 0.01) { n.depth = half[n.ax] * 2; n.through = true; } if (n.depth > 0.04) addHole(q, n); }
  for (const m of p.marks) if ((!o.keepM || o.keepM(m)) && !(m.along && p.st.kind !== 'box' && st.kind === 'box')) addMark(q, { x: m.x - c[0] + (m.t ? Math.tan(m.t) * c[2] : 0), t: m.t, z: m.z - (m.along && m.a === 1 ? c[1] : m.along && p.st.kind !== 'box' && !m.s ? 0 : c[2]), along: m.along, a: m.a, oc: m.oc, w: m.w, from: m.from, kind: m.kind, f: m.f, fs: m.fs, lz: m.lz - (m.f === 2 ? c[1] : c[2]), ld: m.ld, xo: m.xo, s: m.s ? m.s.map(v => v - c[3 - (m.along ? (m.a === 1 ? 1 : 2) : 0) - m.f]) : null });
  for (const n of p.nails) { const l = [n.p[0] - c[0], n.p[1] - c[1], n.p[2] - c[2]]; if (Math.abs(l[0]) <= nh[0] + 0.01 && Math.abs(l[1]) <= nh[1] + 0.01 && Math.abs(l[2]) <= nh[2] + 0.01) addNail(q, { p: l, n: n.n, len: n.len, t: n.t, sunk: n.sunk }); }
  if (q.holes.some(realHole)) regeo(q); carryArt(p, q, c, o.keepA); glueCarry(p, q); return o.asIs || !q.cells ? q : tighten(q);
}
function recut(p, b, extra) {                                // p made again from timber that just fills the box b (in p's own frame), with every cut it has and those in extra. A mitred end or a rounded corner becomes a cut like any other
  const size = [0, 1, 2].map(i => b.hi[i] - b.lo[i]), c = [0, 1, 2].map(i => (b.hi[i] + b.lo[i]) / 2), cuts = p.cuts.concat(extra || []), half = [p.hx, p.hy, p.hz];
  if (p.skL || p.skR) for (const pl of stockPlanes(p).slice(0, 2)) cuts.push({ K: [[-pl.n[0], -pl.n[1], -pl.n[2], -pl.d]] });
  if (p.st.kind !== 'box') for (const pl of stockPlanes(p).slice(2)) cuts.push({ K: [[-pl.n[0], -pl.n[1], -pl.n[2], -pl.d, 0, 0, 0]] });     // a piece of a dowel: its round side, as the cuts that leave it
  const sg = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (let i = 0; i < 4; i++) { const r = p.er[i]; if (r <= 0.01) continue; const cy = sg[i][0] * (p.hy - r), cz = sg[i][1] * (p.hz - r), a1 = -i * Math.PI / 2, a0 = a1 + Math.PI / 2;
    for (let k = 0; k < 6; k++) { const a = a0 + (a1 - a0) * (k + 0.5) / 6; cuts.push({ K: [[0, -Math.cos(a), -Math.sin(a), -(cy * Math.cos(a) + cz * Math.sin(a) + r), 0, cy, cz]] }); } }
  return remake(p, { st: mkStock(size[2], size[1]), L: size[0], c, skL: 0, skR: 0, cuts, asIs: true, er: [0, 0, 0, 0], shave: h => Math.max(0, half[h.ax] - h.sg * c[h.ax] - size[h.ax] / 2) });   // a hole is as much shallower as its face has come down
}
function tighten(p) {                                        // after a cut a part may be smaller than the timber it was cut from. It is then re-made at its real size, standing where it stood
  if (!p.cells) return p; if (!p.cells.length) { removePiece(p); return null; }
  if (p.cells.length > 1) { const big = sunder(p); if (big) return big; }
  const b = cellsBox(p.cells), e = [p.ext, p.hy, p.hz]; if ([0, 1, 2].every(i => Math.abs(b.lo[i] + e[i]) < 0.004 && Math.abs(b.hi[i] - e[i]) < 0.004)) return p;
  if (p.st.kind !== 'box' && Math.abs(b.lo[0] + e[0]) < 0.004 && Math.abs(b.hi[0] - e[0]) < 0.004 && [1, 2].every(i => b.lo[i] + e[i] < 0.15 && e[i] - b.hi[i] < 0.15)) return p;   // a dowel with a notch in its side, or a flat along it no deeper than 1.5 mm, is still a dowel: it goes in its hole, and is driven and sawn off as one
  const q = recut(p, b); q.grp = p.grp; q.float = p.float; if (SB.sel === p) SB.sel = q; removePiece(p); return q;
}
function addCut(p, cut) { p.cuts.push(cut); regeo(p); return tighten(p); }
function islands(cells) {                                    // which cells hang together. A cut can leave a part in two pieces, or more
  const n = cells.length, up = cells.map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, by = new Map();
  cells.forEach((c, i) => { for (const f of c.f) { let g = by.get(f.pl); if (!g) by.set(f.pl, g = [[], []]); g[f.s > 0 ? 0 : 1].push([i, f]); } });
  for (const [pl, g] of by) for (const [i, f] of g[0]) for (const [j, o] of g[1]) { if (find(i) === find(j)) continue; let v = f.v; const m = o.v.length;
    for (let k = 0; k < m && v; k++) { const a = o.v[k], b = o.v[(k + 1) % m], e = kcross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [-pl.n[0], -pl.n[1], -pl.n[2]]), l = Math.hypot(e[0], e[1], e[2]); if (l < 1e-9) continue; e[0] /= l; e[1] /= l; e[2] /= l; v = clipPoly(v, e, kdot(e, a))[0]; }
    if (v && polyArea(v) > 1e-6) up[find(i)] = find(j); }
  const out = new Map(); cells.forEach((c, i) => { const r = find(i); if (!out.has(r)) out.set(r, []); out.get(r).push(c); }); return [...out.values()];
}
const cellCut = c => { const K = c.f.map(f => [f.pl.n[0] * f.s, f.pl.n[1] * f.s, f.pl.n[2] * f.s, f.pl.d * f.s]); return { K, lo: c.lo.slice(), hi: c.hi.slice() }; };
function sunder(p) {                                         // a part in several pieces becomes several parts. Returns the largest, or null if p was whole
  const parts = islands(p.cells); if (parts.length < 2) return null; const vol = cs => { const b = cellsBox(cs); return (b.hi[0] - b.lo[0]) * (b.hi[1] - b.lo[1]) * (b.hi[2] - b.lo[2]); }, chip = cs => { const b = cellsBox(cs); return Math.min(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]) < 0.06; }; parts.sort((a, b) => vol(b) - vol(a));
  const made = parts.slice(0, 12).map((keep, i) => { if (i && chip(keep)) return null;                          /* a sliver is swept away with the shavings */
    const b = cellsBox(keep), extra = []; parts.forEach((o, j) => { if (j !== i) for (const c of o) if ([0, 1, 2].every(k => c.lo[k] < b.hi[k] - KT && c.hi[k] > b.lo[k] + KT)) extra.push(cellCut(c)); });   // each piece is cut to its own length and width; only wood of another piece that reaches inside that has to be taken out of it
    return recut(p, b, extra); }).filter(Boolean);
  if (made.length && p.grp !== p.id && !loose(p)) made[0].grp = p.grp; for (const q of made) q.float = p.float; if (SB.sel === p) SB.sel = made[0] || null; removePiece(p); return made[0] || null;
}
const GLUE_GAP = 0.05;                                       // glue holds across half a millimetre of gap, and no more: the wood itself has to come that close, not just the boxes round it
const GLUELINE = 'The parts only touch along a line or at a point. Glue only holds where flat faces press together, or a peg sits in its hole.';
const glues = (a, q) => solidHit(a, q, -GLUE_GAP) && (seam(a, q).length > 0 || pegRings(a, q).length > 0 || pegRings(q, a).length > 0);      // touching is not enough: faces that lie flat against each other, or a peg in its hole (a dowel along a board's side touches on a line, and glue holds nothing there)
function sbGlue(p) {
  const mine = groupOf(p), found = new Set(), pairs = [];
  for (const q of SB.pieces) if (q.grp !== p.grp) for (const a of mine) if (glues(a, q)) { found.add(q.grp); pairs.push([a, q]); }
  const dry = mine.filter(q => q !== p && glues(p, q) && !SB.glued.has(glueKey(p, q)));              // a joint that was only driven home, or nailed, can be glued as well
  if (!found.size && !dry.length) { toast(mine.length > 1 ? 'It is glued to everything it touches already.' : SB.pieces.some(q => q.grp !== p.grp && mine.some(a => solidHit(a, q, -GLUE_GAP))) ? GLUELINE : 'Nothing is touching it yet. Put the parts together with the Hand first, then glue.'); return; }
  for (const q of dry) pairs.push([p, q]); for (const q of SB.pieces) if (found.has(q.grp)) q.grp = p.grp; const all = groupOf(p); for (const q of all) q.float = false;
  glueOn(pairs); SB.swing = 0.5; hit(0, 0.3, 0.25, 500); toast(found.size ? 'Glued. ' + all.length + ' parts are now one piece.' : 'Glued into its joint.'); settleAll(); sbRefresh();   // the glue is squeezed out along every seam it holds (07b-glue.js)
}
function knock(p) {
  if (loose(p)) return; const mates = groupOf(p).filter(q => q !== p);
  for (const n of p.nails.slice()) { const got = nailReach(p, n); if (mates.some(q => got.has(q))) pullNail(p, n); } for (const q of mates) for (const n of q.nails.slice()) if (nailReach(q, n).has(p)) pullNail(q, n);
  glueOff(p); p.grp = ++SB.n; toast(p.st.kind !== 'round' && pegOf([p]) ? 'Knocked loose, but a peg still runs through it: it moves only along the peg until the peg is out.' : 'Knocked loose.'); thunk(); settleAll(); sbRefresh();
}
const describe = p => { const n = groupOf(p).length; return p.st.name + ', ' + cmS(p.L) + ' cm long, ' + SPECIES[p.sp].name.toLowerCase() + (n > 1 ? ', joined to ' + (n - 1) + (n > 2 ? ' other parts' : ' other part') : ''); };

/* ---------- pointing at parts */
function sbPick() { ray.setFromCamera(mouse.ndc, camera); const h = ray.intersectObjects(SB.meshes, false); return h.length ? h[0] : null; }
function faceOf(pk) { const n = pk.face.normal, a = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)], ax = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2; return { ax, sg: n.getComponent(ax) > 0 ? 1 : -1 }; }
const PA = V3(0, 0, 0), PB = V3(0, 0, 0);
function pxPerCm(p, l, ax) {                                 // how many pixels a centimetre along one of a part's axes covers on the screen, at a place on the part
  PA.copy(l); PB.copy(l); PA.setComponent(ax, l.getComponent(ax) - 0.5); PB.setComponent(ax, l.getComponent(ax) + 0.5); p.mesh.localToWorld(PA).project(camera); p.mesh.localToWorld(PB).project(camera);
  return Math.max(0.01, Math.hypot((PB.x - PA.x) * window.innerWidth, (PB.y - PA.y) * window.innerHeight) / 2);
}
/* A saw brought near a pencil line catches it, and sets itself beside the line, not on it: the wood the blade takes comes off the far side from the end the line was
   measured from, so the piece that was measured comes out at its length, and the line stays on it. A line drawn freehand loses the wood on the side the pointer is on.
   A cut at an angle is set the same way where it crosses the middle of the part, which is where lengths are reckoned: the piece comes out at its length along its centre line.
   CATCH.on: a line is caught. CATCH.s: which side of it the line stays on (the blade is on the other). CATCH.why: a line is near that the saw can't take, and why. */
const CATCH = { on: false, tick: false, s: 0, why: null }, CATCH_PX = 14, SLIVER = 0.35;      // SLIVER: less than this left beside a line sawn to already, and the pointer near it, is taken to mean that line, not a trim (the arrow keys still set a trim)
/* CATCH_PX: how near, in pixels, the pointer is to be to a line for the saw to take it. */
const atEnd = (p, m) => m.along ? Math.abs((m.a === 1 ? p.hy : p.hz) - Math.abs(m.z)) < 0.06 : Math.abs(p.hx - Math.abs(m.x)) < 0.06;      // a line the saw has been to already: on the end (or the edge) it left, square or slanted (a line at an angle, or a length marked square through which a mitre was cut, is on that end where it crosses the middle)
function lineCatch(p, l, raw, along, kerf, a) {              // a: of the lines along, those at a distance across (2, the default) or at a height (1)
  let best = null, bd = CATCH_PX / pxPerCm(p, l, along ? (a === 1 ? 1 : 2) : 0); CATCH.sawn = null; for (const m of p.marks) { if (m.along !== along || m.kind || (along && (m.a || 2) !== (a || 2))) continue; if (atEnd(p, m)) { if ((along ? Math.abs(m.z - raw) : m.t ? Math.abs(l.x - Math.tan(m.t) * l.z - m.x) : Math.abs(m.x - l.x)) < bd) CATCH.sawn = 'This line has been sawn already: it is the ' + (along ? 'edge' : 'end') + ' of this piece now. Point at a line that is not cut yet.'; continue; } /* a line sawn to is no line to take; it only says why there is nothing to cut right at it */  const d = along ? Math.abs(m.z - raw) : m.t ? Math.abs(l.x - Math.tan(m.t) * l.z - m.x) : Math.min(Math.abs(m.x - raw), Math.abs(m.x - l.x));   /* a blade set at an angle is near the line if the pointer is, wherever it crosses the middle */ if (d < bd) { bd = d; best = m; } }
  if (!best) return null; const v = along ? best.z : best.x, h = along ? (a === 1 ? p.hy : p.hz) : p.hx; CATCH.m = best;
  CATCH.on = true; CATCH.s = best.from || (raw < v ? 1 : -1); const c = v - CATCH.s * kerf / 2;
  CATCH.room = mm2(h - Math.abs(v)); return c;
}
function sawnNear(p, pt, along, a) {                         // a line on another part, butted against this one, that has been sawn to: the two are separate pieces lying end to end
  for (const q of SB.pieces) { if (q === p || q.gone) continue; const l = q.mesh.worldToLocal(LWV.copy(pt)), h = [q.hx, q.hy, q.hz]; if (Math.abs(l.x) > q.hx + 0.6 || Math.abs(l.y) > q.hy + 0.6 || Math.abs(l.z) > q.hz + 0.6) continue;
    for (const m of q.marks) { if (m.kind || !atEnd(q, m)) continue; const ax = m.along ? (m.a === 1 ? 1 : 2) : 0, v = m.along ? m.z : m.x; if (Math.abs(l.getComponent(ax) - v) * pxPerCm(q, l, ax) < CATCH_PX) return q; } }
  return null;
}
const LWV = V3(0, 0, 0);
/* The line the saw is to take is the one the pointer is near, whichever way it runs (sawPick, 07d-saw.js): of the lines across and the lines along that the pointer is
   within CATCH_PX of, the nearer, in pixels. e: the way the saw goes in (sawWay). a: the angle a blade across is set at. Gives the line, or null. A line drawn at an angle
   is taken only where the saw can be set at one: on a board lying on its face. */
function lineWay(p, pt, e, a) {
  const l = p.mesh.worldToLocal(LWV.copy(pt)), raw = l.x - Math.tan(a) * l.z, ha = p.st.kind !== 'box' ? 0 : Math.abs(e.y) > 0.5 ? 2 : Math.abs(e.z) > 0.5 ? 1 : 0;
  let best = null, bd = CATCH_PX; const kx = pxPerCm(p, l, 0), ka = ha ? pxPerCm(p, l, ha) : 0;
  for (const m of p.marks) { if (m.kind || (m.t && Math.abs(e.y) < 0.978) || atEnd(p, m)) continue; let d; if (!m.along) d = (m.t ? Math.abs(l.x - Math.tan(m.t) * l.z - m.x) : Math.min(Math.abs(m.x - raw), Math.abs(m.x - l.x))) * kx; else if (ha && (m.a || 2) === ha) d = Math.abs(m.z - l.getComponent(ha)) * ka; else continue; if (d < bd) { bd = d; best = m; } }
  return best;
}
const caughtOut = (c, ok, edge) => { if (c == null || ok) return; CATCH.on = false; CATCH.why = 'Your line is only ' + CATCH.room + ' mm from the ' + edge + ': too near it to saw to. Sand or plane down to the line instead.'; };
function aimX(p, pt, a, kerf) {                              // where a line or a blade lands across a part, measured on its centre line. kerf: it is a saw, of that width, and catches pencil lines
  const t = Math.tan(a), m = kerf ? SAWEDGE + kerf / 2 : 0.1, lo = -p.hx + m + Math.abs(Math.tan(p.skL) - t) * p.hz, hi = p.hx - m - Math.abs(Math.tan(p.skR) - t) * p.hz; CATCH.on = CATCH.tick = false; CATCH.why = null; if (lo > hi) return null;   // a saw trims as little as 1.5 mm off an end, and a pencil line goes as near it as 1 mm
  const l = p.mesh.worldToLocal(VA.copy(pt)), raw = l.x - t * l.z; let x = SB.fine != null && SB.fineP === p ? SB.fine : snap(raw);
  if (kerf && !(SB.fine != null && SB.fineP === p)) { const c = lineCatch(p, l, raw, false, kerf); if (c != null && c >= lo && c <= hi) x = c; else { caughtOut(c, false, 'end'); if (!CATCH.why && (x < lo || x > hi || p.hx - Math.abs(x) - kerf / 2 < SLIVER)) CATCH.why = CATCH.sawn || (sawnNear(p, pt, false) ? 'That line is on the end of the next piece: it has been sawn already. The two are separate pieces, lying end to end.' : null); if (CATCH.why) return null; /* a line sawn to, at the pointer, where the saw could only take a sliver off the end */  CATCH.tick = p.st.kind === 'box' && !!tickNear(p, l, raw, 8); } }
  x = clamp(x, lo, hi); SB.hx = x; SB.fineP = p; return x;
}
/* Where a saw lands along the grain (ripN, 07d-saw.js): on a board lying on its face, across its width, catching a line along it; on its edge, across its thickness; a dowel,
   across its round. s along N from the middle. */
const SAWEDGE = 0.15;
function aimRip(p, pt, kerf, N) {
  if (p.st.kind === 'box' && Math.abs(N.z) > 0.999) return aimZ(p, pt, kerf);
  const m = ripHalf(p, N) - SAWEDGE - kerf / 2; CATCH.on = CATCH.tick = false; CATCH.why = null; if (m <= 0) return null; const l = p.mesh.worldToLocal(VA.copy(pt)), fine = SB.fine != null && SB.fineP === p;
  let s = fine ? SB.fine : snap(l.y * N.y + l.z * N.z); if (!fine && p.st.kind === 'box') { const c = lineCatch(p, l, l.y, true, kerf, 1); if (c != null && Math.abs(c) <= m) s = c; else { caughtOut(c, false, 'face'); if (!CATCH.why && ripHalf(p, N) - Math.abs(s) - kerf / 2 < SLIVER) CATCH.why = CATCH.sawn; if (CATCH.why) return null; } }      // resawn on its edge: to a line along it, marked on the edge
  s = clamp(s, -m, m); SB.hx = s; SB.fineP = p; SB.hl = l.x; return s;
}
function aimZ(p, pt, kerf) {                                 // the same, along a board
  const m = p.hz - (kerf ? SAWEDGE + kerf / 2 : 0.5); CATCH.on = false; CATCH.why = null; if (p.st.kind !== 'box' || m <= 0) return null;
  const l = p.mesh.worldToLocal(VA.copy(pt)); let z = SB.fine != null && SB.fineP === p ? SB.fine : snap(l.z);
  if (kerf && !(SB.fine != null && SB.fineP === p)) { const c = lineCatch(p, l, l.z, true, kerf); if (c != null && Math.abs(c) <= m) z = c; else { caughtOut(c, false, 'edge'); if (!CATCH.why && p.hz - Math.abs(z) - kerf / 2 < SLIVER) CATCH.why = CATCH.sawn || (sawnNear(p, pt, true) ? 'That line is on the edge of the next piece: it has been sawn already. The two are separate pieces, lying side by side.' : null); if (CATCH.why) return null; } }
  z = clamp(z, -m, m); SB.hx = z; SB.fineP = p; SB.hl = l.x; return z;
}
const faceSign = p => VA.copy(AXV[1]).applyQuaternion(p.mesh.quaternion).dot(VB.copy(camera.position).sub(p.mesh.position)) >= 0 ? 1 : -1;
function showPrev(m, p, x, y, z, sx, sy, sz, ry) { if (m.parent !== p.mesh) p.mesh.add(m); m.visible = true; m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(0, ry || 0, 0); }
const AIM = { at: V3(0, 0, 0), n: V3(0, 1, 0), on: false, g: null, u: null, span: null, dot: null };   // the point the tool in the hand will work at, drawn over everything by aimFrame (08e-aim.js)
function toolPose(name, v, q, rate, w, n) {                  // w: the point the tool is working at, when that is not its own origin. n: which way the wood looks there
  const u = tools[name].userData; u.t[0] = v.x; u.t[1] = v.y; u.t[2] = v.z; u.q = (u.q || new THREE.Quaternion()).copy(q); u.rate = rate; (u.w || (u.w = V3(0, 0, 0))).copy(w || v); (u.n || (u.n = V3(0, 1, 0))).copy(n || AXV[1]); u.fix = false;
  AIM.on = !!w; AIM.u = null; AIM.span = null; if (w) { AIM.at.copy(w); AIM.n.copy(u.n); }  // a saw or a drill has its origin off the wood: the bench says where those work (aimSaw, aimDrill)
}
/* A tool brought to a face of the wood: stood on it as it would stand on the bench top, whichever way that face looks, so that it lies against the wood and not through it. */
const QO = new THREE.Quaternion();
function toolOn(name, at, n, lift, rx, ry, rz, rate) { QO.setFromUnitVectors(AXV[1], n).multiply(QT.setFromEuler(EU.set(rx, ry, rz))); toolPose(name, SV[5].copy(at).addScaledVector(n, lift), QO, rate, at, n); }
/* The player's own way of holding a tool: turned about the wood's face, and tipped away or toward, about the point it works at. Kept for each tool (SB.grip), set with , . < > or the buttons.
   A saw in its cut stays as the cut has it, and the tools that lie flat or stand square (planes, drills, rules) turn but do not tip. */
const HQ = new THREE.Quaternion(), FLAT = { plane: 1, sand: 1, shave: 1, drill: 1, tslot: 1, dist: 1, rule: 1, caliper: 1, angle: 1 };
function applyHold(name, kind) {
  const u = tools[name].userData, g = SB.grip[SB.tool]; if (!g || !u.q || u.fix || !u.w || (!g[0] && !g[1])) return;
  HQ.setFromAxisAngle(u.n, g[0]); if (g[1] && !FLAT[kind]) HQ.multiply(QT.setFromAxisAngle(level(SV[4], cam.caz + Math.PI / 2, u.n), -g[1]));
  u.q.premultiply(HQ); SV[5].set(u.t[0] - u.w.x, u.t[1] - u.w.y, u.t[2] - u.w.z).applyQuaternion(HQ); u.t[0] = u.w.x + SV[5].x; u.t[1] = u.w.y + SV[5].y; u.t[2] = u.w.z + SV[5].z;
}
function drillPose(name, p, ax, sg, l, depth, rate) { const n = V3(0, 0, 0).copy(AXV[ax]).multiplyScalar(sg); toolPose(name, p.mesh.localToWorld(V3(l[0], l[1], l[2]).addScaledVector(n, -depth)), p.mesh.quaternion.clone().multiply(QT.setFromUnitVectors(AXV[1], n)), rate, null, V3(n.x, n.y, n.z).applyQuaternion(p.mesh.quaternion)); }
/* A hammer or a mallet in the hand: one face of its head turned to the wood and square to it, the handle out toward the right hand of whoever is looking.
   It is raised by turning it about the hand, as an arm does. STRIKE: where that face is along the head, how high the head's middle is in the model, how far down the handle the hand has it. */
const STRIKE = { mallet: [6.1, 6, 25], hammer: [5.3, 2.6, 22], genno: [3.85, 2.2, 25], zhuding: [-4.5, 4, 19] }, SQ = new THREE.Quaternion(), SR = new THREE.Quaternion(), SV = [0, 1, 2, 3, 4, 5, 6].map(() => V3(0, 0, 0));
const level = (v, yaw, n) => { v.set(Math.sin(yaw), 0, Math.cos(yaw)); v.addScaledVector(n, -v.dot(n)); if (v.lengthSq() < 0.01) v.set(n.y, n.z, n.x).cross(n); return v.normalize(); };   // toward the viewer, turned by yaw, laid in the face that looks along n
const pickN = pk => pk && pk.face ? SV[6].copy(pk.face.normal).applyQuaternion(pk.object.quaternion).normalize() : SV[6].set(0, 1, 0);       // which way the wood looks where it was pointed at
function strikePose(name, at, n, raise, rate) {              // at: the point struck. n: which way the wood's face looks there. raise: how far the head is lifted, as an angle at the hand
  const [fx, yc, grip] = STRIKE[name], [X, Y, Z, A, H, P] = SV; level(Z, cam.caz + 0.55, n);
  X.copy(n).multiplyScalar(fx > 0 ? -1 : 1); Y.crossVectors(Z, X); SQ.setFromRotationMatrix(M4.makeBasis(X, Y, Z));
  P.set(fx, yc, 0).applyQuaternion(SQ).multiplyScalar(-1).add(at); H.set(0, yc, grip).applyQuaternion(SQ).add(P);           // where the tool's origin and the hand are with the face on the wood
  SR.setFromAxisAngle(A.crossVectors(n, Z).normalize(), raise).multiply(SQ);
  toolPose(name, P.set(0, yc, grip).applyQuaternion(SR).multiplyScalar(-1).add(H), SR, rate, at, n);
}
/* A fret saw standing in its cut: the blade through the wood and leaning toward the hand, its frame turned so that it is seen from the side. FRET: how far the blade runs beyond the model's origin. */
const FRET = { coping: 8, mawashi: 12.2, gangsi: 13.8 };
function fretPose(name, at, n, bob, rate) {                  // bob: how far along its blade the stroke has it just now
  const [X, Y, Z, A, H, P] = SV; Z.copy(n);                                                                                    // held upright over the wood, as it will go into it: the frame out to the side, seen side on
  Y.setFromMatrixColumn(camera.matrixWorld, 0); Y.addScaledVector(Z, -Y.dot(Z)); if (Y.lengthSq() < 1e-4) Y.set(1, 0, 0); Y.normalize(); X.crossVectors(Y, Z);
  toolPose(name, P.copy(at).addScaledVector(Z, (FRET[name] || 8) + 1 + bob), SQ.setFromRotationMatrix(M4.makeBasis(X, Y, Z)), rate, at, n);      // held over the wood, the blade's end a centimetre above it: not in it
}
/* A rasp or a file laid to the wood: along the corner it is taking off (or over the face, when it is at no corner), its flat on the wood, the far end low and the handle out toward the hand.
   The models stand leaning on their tips, 0.55 from upright, flat face to the back: RASPU undoes that. */
const RASPU = new THREE.Matrix4().makeBasis(V3(Math.sin(0.55), Math.cos(0.55), 0), V3(-Math.cos(0.55), Math.sin(0.55), 0), V3(0, 0, 1)).transpose(), RASPW = new THREE.Matrix4();
function raspPose(name, at, along, out, slide, rate) {      // along: the corner's direction, or null. out: the way the corner, or the face, looks. slide: how far the stroke has it along itself
  const [X, Y, Z, A, H, P] = SV; level(A, cam.caz + 0.6, out); if (along) { H.copy(along).normalize(); if (H.dot(A) < 0) H.multiplyScalar(-1); } else H.copy(A);
  H.multiplyScalar(Math.cos(0.26)).addScaledVector(out, Math.sin(0.26)).normalize(); Z.copy(out).addScaledVector(H, -out.dot(H)).normalize(); Y.crossVectors(Z, H);
  toolPose(name, P.copy(at).addScaledVector(H, slide - 9), SQ.setFromRotationMatrix(RASPW.makeBasis(H, Y, Z).multiply(RASPU)), rate, at, out);
}
function blockPose(name, p, pk, lift) {                      // a plane or a sanding block flat on a face, lined up with the grain, its handle (the models' -x end) toward you
  const f = faceOf(pk), y = V3(0, 0, 0).copy(AXV[f.ax]).multiplyScalar(f.sg), x = V3(0, 0, 0).copy(f.ax === 0 ? endWay(p) : AXV[0]);      // on an end, across its level side (07f-round.js)
  if (p.mesh.worldToLocal(VA.copy(camera.position)).sub(p.mesh.worldToLocal(VB.copy(pk.point))).dot(x) > 0) x.negate(); const z = V3(0, 0, 0).crossVectors(x, y);
  const n = VB.copy(y).applyQuaternion(p.mesh.quaternion); toolPose(name, VA.copy(pk.point).addScaledVector(n, lift), p.mesh.quaternion.clone().multiply(QT.setFromRotationMatrix(M4.makeBasis(x, y, z))), 30, pk.point, n);
}
function idle(name, kind, pk) {                              // a tool with nothing to do where it is: laid by, over the bench, or against the face of the part it is pointed at
  const h = S.hover; if (!h) return; const r = kind === 'saw' ? [1.5, 0, Math.PI / 2, Math.PI / 2, 12] : kind === 'drill' ? [3, Math.PI / 2, 0.3, 0, 12] : [kind === 'plane' || kind === 'sand' ? 1.5 : 0.3, 0, 0.35, 0, 18];
  if (pk) toolOn(name, h, pickN(pk), r[0], r[1], r[2], r[3], r[4]); else toolTo(name, h.x, h.y + r[0], h.z, r[1], r[2], r[3], r[4]);
}
function drillTarget(pk, t) {
  const p = pk.object.userData.p, rs = roundSide(p, pk), f = rs || faceOf(pk), ax = f.ax, sg = f.sg;      // across a dowel too, square to the flat laid to its side (07f-round.js), for a pin or a peg
  const r = t.bits[bitI(t)] / 2, h = [p.hx, p.hy, p.hz], l = p.mesh.worldToLocal(pk.point.clone()).toArray(); l[ax] = sg * h[ax];
  if (rs) { if (r > p.st.r - 0.15) return { p, bad: 'That bit is as wide as the dowel and would cut it in two. Press\u00a0[ for a smaller bit.' }; const j = 3 - ax, mx = p.st.r - r - 0.1, c = drillCatch(p, l, 0, h[0]);
    l[j] = Math.abs(l[j]) < 0.3 ? 0 : clamp(snap(l[j]), -mx, mx); l[0] = clamp(c[0], -(h[0] - r - 0.1), h[0] - r - 0.1); return { p, ax, sg, l, r, thick: h[ax] * 2, lines: c[1], side: true }; }      // through its middle, unless pointed well off it
  if (p.st.kind === 'round') { if (r > p.st.r - 0.15) return { p, bad: 'That bit is as wide as the dowel and would leave no wall round the hole. Press\u00a0[ for a smaller bit.' };      // a hole in a dowel's end leaves a wall round it
    const m = Math.hypot(l[1], l[2]), mx = Math.max(0, p.st.r - r - 0.1), k = m > mx ? mx / (m || 1) : 1; l[1] = snap(l[1] * k); l[2] = snap(l[2] * k); }
  else for (let i = 0; i < 3; i++) if (i !== ax && r * 2 > h[i] * 2 - 0.2) return { p, bad: 'That bit is ' + dim(r * 2) + ' mm wide and this face only ' + dim(h[i] * 2) + ' mm, so it would break out the sides. Press\u00a0[ for a smaller bit.' };      // a bit wider than the face it goes into leaves no wall either side
  let lines = 0; if (p.st.kind !== 'round') for (let i = 0; i < 3; i++) if (i !== ax) { const mx = Math.max(0, h[i] - r - 0.1), c = drillCatch(p, l, i, h[i]); lines += c[1]; l[i] = clamp(c[0], -mx, mx); }
  return { p, ax, sg, l, r, thick: h[ax] * 2, lines };
}
/* The bit is drawn to what a hand would set its point on: where pencil lines cross, a line, the middle, or a whole centimetre in from the nearer edge, when the pointer is within
   a few pixels of it. Gives [where, 1 if that is a pencil line]. */
function drillCatch(p, l, i, hi) {
  const raw = l[i], reach = 9 / pxPerCm(p, V3(l[0], l[1], l[2]), i); let best = null, bd = reach, line = 0;
  for (const m of p.marks) { const v = i === 0 && !m.along ? m.x : i === 2 && m.along ? m.z : null; if (v != null && Math.abs(v - raw) < bd) { bd = Math.abs(v - raw); best = v; line = 1; } }
  if (best != null) return [best, line];
  const cm = Math.sign(raw || 1) * (hi - Math.round(hi - Math.abs(raw)));                                     // a whole centimetre from the nearer edge
  for (const v of [0, cm]) if (Math.abs(v - raw) < Math.min(bd, 4 / pxPerCm(p, V3(l[0], l[1], l[2]), i) + 0.0001)) { bd = Math.abs(v - raw); best = v; }
  return [best != null ? best : snap(raw), 0];
}
function inUnit(L, unit) {                                   // a length in the measuring tool's own measure, beside the millimetres
  if (unit === 'inch') { const n = Math.round(L / 2.54 * 16), w = Math.floor(n / 16); let f = n % 16, d = 16; while (f && f % 2 === 0) { f /= 2; d /= 2; } return (w || !f ? w + ' ' : '') + (f ? f + '/' + d + ' ' : '') + 'in'; }
  if (unit === 'shaku') { const bu = L / 0.30303; return (bu >= 100 ? Math.floor(bu / 100) + ' 尺 ' : '') + Math.floor(bu % 100 / 10) + ' 寸 ' + (bu % 10).toFixed(1) + ' 分'; }
  if (unit === 'luban') { const k = LUBAN[Math.min(7, Math.floor(L % 42.9 / 5.3625))]; return k[0] + ' ' + k[1] + ', ' + k[2] + ' · ' + (k[3] ? 'lucky' : 'unlucky'); }
  return '';
}
const deg = r => (Math.abs(r) * 180 / Math.PI).toFixed(1) + '°';
function calText(p, pk) {
  const f = faceOf(pk), l = p.mesh.worldToLocal(VA.copy(pk.point)).toArray();
  for (const h of p.holes) if (h.ax === f.ax && h.sg === f.sg && Math.hypot(h.p[0] - l[0], h.p[1] - l[1], h.p[2] - l[2]) < h.d / 2 + 0.1) return 'A ' + dim(h.d) + ' mm hole, ' + (h.through ? 'right through' : mm2(h.depth) + ' mm deep');
  return (p.st.kind === 'round' ? 'Ø' + dim(p.st.r * 2) + ' mm × ' + cmS(p.L) + ' cm long' : cmS(p.L) + ' cm long × ' + mm2(p.hz * 2) + ' mm wide × ' + mm2(p.hy * 2) + ' mm thick') + (p.skL || p.skR ? ', its ends cut at ' + deg(p.skL) + ' and ' + deg(p.skR) : ', square ends');
}
const axisOf = p => V3(1, 0, 0).applyQuaternion(p.mesh.quaternion);
