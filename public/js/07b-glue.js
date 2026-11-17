// Kerf · Glue that can be seen: a bead squeezed out along every seam it holds, white while it is wet, drying to a thin amber line.
'use strict';
/* Which parts are glued to which is kept as pairs (SB.glued). The lines are drawn from that and from where the two parts meet now,
   so they follow a part that is cut, go when one is knocked loose, and come back with a bench that is opened again. */
const GLUE = { wet: new THREE.Color(0xf7f2e4), dry: new THREE.Color(0xe8cc86), meshes: new Map(), at: new Map(), dirty: false, WET: 6, DRY: 12, R: [0.07, 0.045] };
SB.glued = new Set();
const glueKey = (a, b) => a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
function flatFaces(p, near) {                                // the flat faces of a part as they stand in the room, those that reach into the box near
  const m = p.mesh.matrixWorld.elements, out = [];
  for (const q of partSkin(p)) { if (q.pl.sm) continue; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], v = q.v.map(a => { const w = [m[0] * a[0] + m[4] * a[1] + m[8] * a[2] + m[12], m[1] * a[0] + m[5] * a[1] + m[9] * a[2] + m[13], m[2] * a[0] + m[6] * a[1] + m[10] * a[2] + m[14]]; for (let i = 0; i < 3; i++) { if (w[i] < lo[i]) lo[i] = w[i]; if (w[i] > hi[i]) hi[i] = w[i]; } return w; });
    if (lo[0] > near.max.x || hi[0] < near.min.x || lo[1] > near.max.y || hi[1] < near.min.y || lo[2] > near.max.z || hi[2] < near.min.z) continue;
    out.push({ v, lo, hi, n: [m[0] * q.n[0] + m[4] * q.n[1] + m[8] * q.n[2], m[1] * q.n[0] + m[5] * q.n[1] + m[9] * q.n[2], m[2] * q.n[0] + m[6] * q.n[1] + m[10] * q.n[2]] }); }
  return out;
}
function seam(a, b) {                                        // the lines round every place where a face of a lies flat against a face of b: where glue is squeezed out. As [x, y, z, x, y, z], in the room
  const ba = a.box.clone().expandByScalar(0.1), bb = b.box.clone().expandByScalar(0.1); if (!ba.intersectsBox(bb)) return [];
  const FA = flatFaces(a, bb), FB = flatFaces(b, ba), seen = new Map(), segs = [], r = v => Math.round(v * 500);
  for (const F of FA) for (const G of FB) { const n = F.n, o = F.v[0]; if (n[0] * G.n[0] + n[1] * G.n[1] + n[2] * G.n[2] > -0.999) continue;                       // the two look straight at each other
    if (Math.abs((G.v[0][0] - o[0]) * n[0] + (G.v[0][1] - o[1]) * n[1] + (G.v[0][2] - o[2]) * n[2]) > GLUE_GAP + 0.005) continue;                                 // and lie as close as glue will hold across
    const t = GLUE_GAP + 0.01; if (F.lo[0] > G.hi[0] + t || F.hi[0] < G.lo[0] - t || F.lo[1] > G.hi[1] + t || F.hi[1] < G.lo[1] - t || F.lo[2] > G.hi[2] + t || F.hi[2] < G.lo[2] - t) continue;
    let u = null; for (let i = 1; i < F.v.length && !u; i++) { const d = [F.v[i][0] - o[0], F.v[i][1] - o[1], F.v[i][2] - o[2]], l = Math.hypot(d[0], d[1], d[2]); if (l > 1e-3) u = [d[0] / l, d[1] / l, d[2] / l]; } if (!u) continue;
    const w = kcross(n, u), to2 = p => { const d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; return [kdot(d, u), kdot(d, w)]; }, I = clip2(F.v.map(to2), G.v.map(to2)); if (I.length < 3) continue;
    let area = 0; for (let i = 0; i < I.length; i++) { const p = I[i], q = I[(i + 1) % I.length]; area += p[0] * q[1] - q[0] * p[1]; } if (Math.abs(area) < 0.02) continue;                // a square millimetre or more of them together
    for (let i = 0; i < I.length; i++) { const p = I[i], q = I[(i + 1) % I.length]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.03) continue; const up = t => [o[0] + u[0] * t[0] + w[0] * t[1], o[1] + u[1] * t[0] + w[1] * t[1], o[2] + u[2] * t[0] + w[2] * t[1]], A = up(p), B = up(q);
      const ka = r(A[0]) + ',' + r(A[1]) + ',' + r(A[2]), kb = r(B[0]) + ',' + r(B[1]) + ',' + r(B[2]), key = ka < kb ? ka + ';' + kb : kb + ';' + ka, old = seen.get(key);
      if (old) { old.dead = true; continue; }               /* a line two pieces of the same meeting share lies in the middle of it, not at its edge */ const s = { s: A.concat(B), dead: false }; seen.set(key, s); segs.push(s); } }
  return segs.filter(s => !s.dead).map(s => s.s);
}
function pegRings(d, q) {                                    // a dowel glued into a hole of q: a ring of glue where it goes in, and where it comes out the far side
  if (d.st.kind !== 'round' || q.st.kind !== 'box') return []; const a = V3(1, 0, 0).applyQuaternion(d.mesh.quaternion), out = [], e1 = V3(0, 1, 0).applyQuaternion(d.mesh.quaternion), e2 = V3(0, 0, 1).applyQuaternion(d.mesh.quaternion);
  const ring = t => { const c = d.mesh.position.clone().addScaledVector(a, t), R = d.st.r, N = 20; for (let i = 0; i < N; i++) { const f = i / N * 6.283185307, g = (i + 1) / N * 6.283185307; out.push([c.x + R * (Math.cos(f) * e1.x + Math.sin(f) * e2.x), c.y + R * (Math.cos(f) * e1.y + Math.sin(f) * e2.y), c.z + R * (Math.cos(f) * e1.z + Math.sin(f) * e2.z), c.x + R * (Math.cos(g) * e1.x + Math.sin(g) * e2.x), c.y + R * (Math.cos(g) * e1.y + Math.sin(g) * e2.y), c.z + R * (Math.cos(g) * e1.z + Math.sin(g) * e2.z)]); } };
  for (const h of q.holes) { if (Math.abs(h.d - d.st.r * 2) > 0.11 || h.depth < 0.2) continue; const dot = a.dot(V3(0, 0, 0).copy(AXV[h.ax]).multiplyScalar(h.sg).applyQuaternion(q.mesh.quaternion)); if (Math.abs(dot) < 0.995) continue;
    const rel = q.mesh.localToWorld(V3(h.p[0], h.p[1], h.p[2])).sub(d.mesh.position), ax = rel.dot(a), T = [q.hx, q.hy, q.hz][h.ax] * 2, s = dot > 0 ? 1 : -1; if (rel.addScaledVector(a, -ax).length() > 0.15) continue;
    if (Math.abs(ax) <= d.hx + 0.02 && d.hx + ax * s > 0.05) ring(ax); if (h.through && Math.abs(ax - s * T) <= d.hx + 0.02 && d.hx - (ax - s * T) * s > 0.05) ring(ax - s * T); }   // the dowel has to reach the face, and have some of itself inside
  return out;
}
function beads(segs, R) {                                    // each line as a six-sided bead of glue
  const pos = [], nor = [], idx = [], N = 6, d = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (const s of segs) { d.set(s[3] - s[0], s[4] - s[1], s[5] - s[2]); const L = d.length(); if (L < 1e-4) continue; d.multiplyScalar(1 / L); e1.set(Math.abs(d.x) < 0.8 ? 1 : 0, Math.abs(d.x) < 0.8 ? 0 : 1, 0).cross(d).normalize(); e2.crossVectors(d, e1); const base = pos.length / 3, x = R * 0.6;
    for (let i = 0; i < N; i++) { const f = i / N * 6.283185307, c = Math.cos(f), k = Math.sin(f), nx = c * e1.x + k * e2.x, ny = c * e1.y + k * e2.y, nz = c * e1.z + k * e2.z;
      pos.push(s[0] - d.x * x + nx * R, s[1] - d.y * x + ny * R, s[2] - d.z * x + nz * R, s[3] + d.x * x + nx * R, s[4] + d.y * x + ny * R, s[5] + d.z * x + nz * R); nor.push(nx, ny, nz, nx, ny, nz); }
    for (let i = 0; i < N; i++) { const a = base + i * 2, b = base + ((i + 1) % N) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
function glueLook(m, age) {                                  // wet: white, shining, a full bead. From six seconds it dries, over twelve more, to a thin amber line
  const k = age === Infinity ? 1 : clamp((age - GLUE.WET) / GLUE.DRY, 0, 1), mat = m.material; mat.color.copy(GLUE.wet).lerp(GLUE.dry, k); mat.opacity = (1 - 0.2 * k) * (age === Infinity ? 1 : clamp(age / 0.35, 0, 1)); mat.roughness = 0.2 + 0.45 * k;
  const R = GLUE.R[0] + (GLUE.R[1] - GLUE.R[0]) * Math.round(k * 4) / 4; if (R !== m.userData.R) { m.geometry.dispose(); m.geometry = beads(m.userData.segs, R); m.userData.R = R; }
}
function glueDraw() {                                        // every line of glue made again, from which parts are glued to which and where they meet now
  GLUE.dirty = false; for (const m of GLUE.meshes.values()) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); } GLUE.meshes.clear();
  const by = new Map(SB.pieces.map(p => [p.id, p])), now = performance.now();
  for (const key of [...SB.glued]) { const ids = key.split('|'), a = by.get(+ids[0]), b = by.get(+ids[1]); if (!a || !b || a.grp !== b.grp) { SB.glued.delete(key); GLUE.at.delete(key); continue; }
    const segs = seam(a, b).concat(pegRings(a, b), pegRings(b, a)); if (!segs.length) continue; a.mesh.updateMatrixWorld(); const inv = new THREE.Matrix4().copy(a.mesh.matrixWorld).invert(), v = new THREE.Vector3();
    const loc = segs.map(s => { const o = []; v.set(s[0], s[1], s[2]).applyMatrix4(inv); o.push(v.x, v.y, v.z); v.set(s[3], s[4], s[5]).applyMatrix4(inv); o.push(v.x, v.y, v.z); return o; });
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0xf7f2e4, roughness: 0.2, metalness: 0, transparent: true })); m.userData = { segs: loc, R: -1 }; m.castShadow = false; m.receiveShadow = true;
    glueLook(m, GLUE.at.has(key) ? (now - GLUE.at.get(key)) / 1000 : Infinity); a.mesh.add(m); GLUE.meshes.set(key, m); }
}
function glueFrame() {                                       // every frame: lines made again if anything changed, and wet glue a little drier
  if (GLUE.dirty) glueDraw(); if (!GLUE.at.size) return; const now = performance.now();
  for (const [key, t0] of [...GLUE.at]) { const age = (now - t0) / 1000, m = GLUE.meshes.get(key); if (m) glueLook(m, age); if (age > GLUE.WET + GLUE.DRY) GLUE.at.delete(key); }
}
function glueOn(pairs) { const now = performance.now(); for (const [a, b] of pairs) { const k = glueKey(a, b); SB.glued.add(k); GLUE.at.set(k, now); } GLUE.dirty = true; }   // these pairs have just been glued
function glueOff(p) { for (const key of [...SB.glued]) { const ids = key.split('|'); if (+ids[0] === p.id || +ids[1] === p.id) { SB.glued.delete(key); GLUE.at.delete(key); } } GLUE.dirty = true; }   // a part knocked loose: its glue lines are broken
function glueCarry(p, q) {                                   // a part made again as q after a cut: what p was glued to, q is
  for (const key of [...SB.glued]) { const ids = key.split('|'), o = +ids[0] === p.id ? +ids[1] : +ids[1] === p.id ? +ids[0] : null; if (o == null) continue; const k = q.id < o ? q.id + '|' + o : o + '|' + q.id; SB.glued.add(k); if (GLUE.at.has(key)) GLUE.at.set(k, GLUE.at.get(key)); } GLUE.dirty = true;
}
function glueSay(p) {                                        // what the bottle would do here, said before it is done
  const mine = groupOf(p), n = new Set(); for (const q of SB.pieces) if (q.grp !== p.grp && mine.some(a => glues(a, q))) n.add(q.grp); let parts = 0; for (const q of SB.pieces) if (n.has(q.grp)) parts++;
  if (parts) return 'Click to glue the ' + p.st.name + ' to ' + (parts === 1 ? 'the part' : 'the ' + parts + ' parts') + ' it touches.'; const dry = mine.filter(q => q !== p && glues(p, q) && !SB.glued.has(glueKey(p, q))).length;
  return dry ? 'Click to glue the ' + p.st.name + ' into its joint.' : mine.length > 1 ? 'It is glued to everything it touches already.' : SB.pieces.some(q => q.grp !== p.grp && mine.some(a => solidHit(a, q, -GLUE_GAP))) ? GLUELINE : 'Nothing is touching the ' + p.st.name + ' yet. Put the parts together with the Hand first, then glue.';
}
