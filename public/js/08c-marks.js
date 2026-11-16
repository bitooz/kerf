// Kerf · Marking out as it is done at a bench: the tape leaves a crow's foot, a square is brought to it and the pencil run along its blade, and the waste gets a cross.
'use strict';
/* The tape does not draw a line across the wood. It leaves a small V at the edge of its blade, the point of the V on the length (a crow's foot). A line across comes from a
   square: its stock against the edge of the board, its blade through the point of the V, and the pencil or the knife run along the blade. The side that is not being kept
   then gets a cross, and the saw goes on that side of the line. A saw takes to a line, not to a crow's foot.
   A mark's kind is 0 for a line and 1 for a crow's foot. f, fs: the face it is on (1 a wide face, 2 an edge; which way that face looks). lz: where the point of the V is
   across that face. ld: which way the V opens. xo: a line that carries the cross on its waste side. */
const MARKS = { sq: null, dots: [] };
const STROKE_F = 'uniform vec3 uH; uniform vec4 uA; uniform vec4 uB; uniform vec3 uF; uniform vec3 uC; varying vec3 vP; varying vec3 vN;\n' +
  'float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / max(dot(d, d), 1e-6), 0.0, 1.0)); }\n' +
  'void main() {\n' +
  '  bool top = uF.x < 1.5; float nn = top ? vN.y : vN.z, pp = top ? vP.y : vP.z, hh = top ? uH.y : uH.z; if (nn * uF.y < 0.9 || pp * uF.y < hh - 0.012) discard;\n' +      /* on its own face only, and only where that face still is */
  '  vec2 q = vec2(vP.x, top ? vP.z : vP.y); float d = min(seg(q, uA.xy, uA.zw), seg(q, uB.xy, uB.zw)), aa = max(fwidth(d), 1e-5), hw = max(uF.z, aa), a = clamp((hw - d) / aa + 0.5, 0.0, 1.0) * (hw > uF.z ? 0.75 : 1.0); if (a < 0.02) discard;\n' +      /* two pixels wide at the least, as the lines are */
  '  gl_FragColor = vec4(uC, a);\n  #include <tonemapping_fragment>\n  #include <encodings_fragment>\n}';
function strokes(p, k, A, B) {                               // two pencil strokes on the face a mark is on, each [u0, v0, u1, v1]: u along the part, v across the face
  const m = new THREE.Mesh(p.mesh.geometry, new THREE.ShaderMaterial({ vertexShader: MARK_V, fragmentShader: STROKE_F, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, extensions: { derivatives: true },
    uniforms: { uH: { value: V3(p.hx, p.hy, p.hz) }, uA: { value: new THREE.Vector4(...A) }, uB: { value: new THREE.Vector4(...B) }, uF: { value: V3(k.f, k.fs, Math.max(k.w, 0.07) / 2) }, uC: { value: graphite.color } } }));
  m.renderOrder = 2; return m;
}
const latOf = (p, k) => k.f === 2 ? p.hy : p.hz;            // half the width of the face a mark is on
function tickMesh(p, k) {                                    // the crow's foot: its point on the length, its two legs opening away from the tape
  const len = clamp(latOf(p, k) - k.ld * k.lz - 0.15, 0.35, 1.4), v = k.lz + k.ld * len; return strokes(p, k, [k.x, k.lz, k.x - 0.4 * len, v], [k.x, k.lz, k.x + 0.4 * len, v]);
}
function crossMesh(p, k) {                                   // the cross on the waste side of a line: the far side from the end it was measured from
  const s = Math.min(0.9, latOf(p, k) - 0.2), u = k.x - k.from * (s + 0.9); return strokes(p, k, [u - s, -s, u + s, s], [u - s, s, u + s, -s]);
}
const bareTicks = p => p.marks.filter(m => m.kind === 1 && !p.marks.some(q => !q.kind && !q.along && Math.abs(q.x - m.x) < 0.03));   // crow's feet with no line squared across them yet
function tickNear(p, l, raw, px) {                           // the bare crow's foot within that many pixels of where the pointer is along the part
  let best = null, bd = px / pxPerCm(p, l, 0); for (const m of bareTicks(p)) { const d = Math.abs(m.x - raw); if (d < bd) { bd = d; best = m; } } return best;
}
const ML = V3(0, 0, 0), MC = V3(0, 0, 0), MQ = new THREE.Quaternion(), MB = new THREE.Matrix4();
function markAim(p, pk) {                                    // where the pencil's line across a part will go: through a crow's foot if one is near, else where the pointer is. { x, tick, line: a line already there, which a click rubs out }
  const x = aimX(p, pk.point, 0); if (x == null) return null; const l = p.mesh.worldToLocal(ML.copy(pk.point)), fine = SB.fine != null && SB.fineP === p, tick = fine || p.st.kind !== 'box' ? null : tickNear(p, l, l.x, 12);
  let line = null, bd = tick ? 0 : fine ? 0.05 : Math.max(0.3, 6 / pxPerCm(p, l, 0)); for (const m of p.marks) { if (m.along || m.kind) continue; const d = Math.abs(m.x - (fine ? x : l.x)); if (d < bd) { bd = d; line = m; } }
  const at = tick ? tick.x : line ? line.x : x; if (at !== x) SB.hx = at; return { x: at, tick, line };
}
function markLine(p, g, t) {                                 // the pencil's click: a line across, squared from the crow's foot if there is one. Shift-clicking a line rubs it out, and its crow's foot with it
  if (g.line && !mouse.shift) { toast('That line is drawn already. Shift-click it to rub it out.'); return; }      // a second click on a line is a slip of the hand far more often than an eraser
  const i = g.line ? p.marks.indexOf(g.line) : -1;
  if (i >= 0) { const x0 = p.marks[i].x; for (let j = p.marks.length - 1; j >= 0; j--) { const m = p.marks[j]; if (!m.along && (j === i || (m.kind === 1 && Math.abs(m.x - x0) < 0.03))) { p.mesh.remove(m.mesh); p.marks.splice(j, 1); } } return; }
  addMark(p, g.tick ? { x: g.x, w: t.lw, from: g.tick.from, f: g.tick.f, fs: g.tick.fs, xo: 1 } : { x: g.x, w: t.lw });
}
/* The square in the other hand while a line across is being drawn: its stock against the edge of the face that is nearer the viewer, its blade flat on the face with one edge
   on the line, its body over the piece that is being kept. Gives where the pencil's point rides, on the line. Model: the stock's inner face at x = 0, the blade out along +x,
   30 long and 4.5 wide from y = 0, flat in z. */
function squareAt(p, pk, x, side) {
  const sq = MARKS.sq; if (!sq || p.st.kind !== 'box') return null;
  const l = p.mesh.worldToLocal(ML.copy(pk.point)), nl = pickN(pk).clone().applyQuaternion(MQ.copy(p.mesh.quaternion).invert()), h = [p.hx, p.hy, p.hz];
  const f = Math.abs(nl.y) >= Math.abs(nl.z) ? 1 : 2; if (Math.abs(nl.x) > 0.7) return null; const lat = f === 1 ? 2 : 1, fs = Math.sign(nl.getComponent(f)) || 1;
  const e = p.mesh.worldToLocal(MC.copy(camera.position)).getComponent(lat) >= 0 ? 1 : -1, X = V3(0, 0, 0).setComponent(lat, -e), Z = V3(0, 0, 0).setComponent(f, fs), Y = V3(0, 0, 0).crossVectors(Z, X);
  const o = V3(Y.x * side > 0 ? x : x - 4.5 * Y.x, 0, 0).setComponent(lat, e * h[lat]).setComponent(f, fs * (h[f] + 0.12));
  sq.quaternion.copy(p.mesh.quaternion).multiply(MQ.setFromRotationMatrix(MB.makeBasis(X, Y, Z))); sq.position.copy(p.mesh.localToWorld(o)); sq.visible = true;
  return p.mesh.localToWorld(V3(x, 0, 0).setComponent(lat, clamp(l.getComponent(lat), -h[lat], h[lat])).setComponent(f, fs * h[f]));
}
/* The sashigane as it lies to mark a length (Shinwa's and Okkakedaisen's films): flat on the face, its long arm along the edge of the board and back toward the end
   that is measured from, its corner on the length, its short arm across the face, where the pencil runs. Model: the corner at 0, the long arm out along +x, the short along +z. */
function squareLay(name, a) {
  const p = a.p, ln = a.ln; if (p.st.kind !== 'box' || ln.ax) return false; const lat = ln.f === 1 ? 2 : 1, h = [p.hx, p.hy, p.hz];
  const X = V3(a.sg, 0, 0), Y = V3(0, 0, 0).setComponent(ln.f, ln.fs), Z = V3(0, 0, 0).crossVectors(X, Y), e = -Math.sign(Z.getComponent(lat));      // it lies one way up, so which edge it is on follows from which end it reads from
  const o = V3(a.x, 0, 0).setComponent(lat, e * h[lat]).setComponent(ln.f, ln.fs * (h[ln.f] + 0.03));
  toolPose(name, p.mesh.localToWorld(o), MQ.copy(p.mesh.quaternion).multiply(new THREE.Quaternion().setFromRotationMatrix(MB.makeBasis(X, Y, Z))), 30, a.b.pt, a.b.n); return true;
}
/* The steel rule laid to measure: flat on the face along the edge, its zero at the end that is measured from. Model: a metre long about its middle along x, zero at -50, flat in y. */
function ruleLay(name, a) {
  const p = a.p, ln = a.ln; if (p.st.kind !== 'box') return false; const h = [p.hx, p.hy, p.hz], ax = ln.ax, f = ln.f;
  const X = V3(0, 0, 0).setComponent(ax, -a.sg), Y = V3(0, 0, 0).setComponent(f, ln.fs), Z = V3(0, 0, 0).crossVectors(X, Y), o = tapeAt(ln, a.ex - a.sg * 50).setComponent(f, ln.fs * (h[f] + 0.02));
  if (!ax) { const lat = f === 1 ? 2 : 1, c = f === 2 ? ln.Y : ln.Z; o.setComponent(lat, Math.abs(c) > 0.01 ? Math.sign(c) * Math.max(0, h[lat] - 1.65) : 0); }      // along the part: by its edge, as the tape
  toolPose(name, p.mesh.localToWorld(o), MQ.copy(p.mesh.quaternion).multiply(new THREE.Quaternion().setFromRotationMatrix(MB.makeBasis(X, Y, Z))), 1e4, a.b.pt, a.b.n); return true;
}
whenModels(() => { const g = dress('trysquare'); if (!g) return; g.visible = false; scene.add(g); MARKS.sq = g; });
/* A crow's foot is a centimetre of pencil: from across the bench it is a few pixels. While a tool that works to it is in hand, each one that has no line yet carries a dot
   that stays the same size on the screen, so that it can be found. */
for (let i = 0; i < 12; i++) { const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0xff6a4d, depthTest: false, transparent: true })), rim = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0x15120f, depthTest: false, transparent: true, opacity: 0.85 }));
  rim.scale.setScalar(1.35); rim.renderOrder = 20.5; rim.frustumCulled = false; d.add(rim); d.renderOrder = 21; d.visible = false; d.frustumCulled = false; scene.add(d); MARKS.dots.push(d); }      // orange in a dark rim: it shows on pale wood and on dark
function marksFrame(kind) {                                  // every frame: the square is put away until it is wanted, and the dots are put on the bare crow's feet
  if (MARKS.sq) MARKS.sq.visible = false; let n = 0;
  if (kind === 'mark' || kind === 'saw' || kind === 'dist') for (const p of SB.pieces) { if (p.gone || !p.marks.length) continue;
    for (const m of bareTicks(p)) { if (n >= MARKS.dots.length) break; const d = MARKS.dots[n++], w = p.mesh.localToWorld(V3(m.x, 0, 0).setComponent(m.f === 2 ? 1 : 2, m.lz).setComponent(m.f, m.fs * (m.f === 2 ? p.hz : p.hy)));
      d.visible = true; d.position.copy(w); d.scale.setScalar(Math.max(0.02, camera.position.distanceTo(w) * Math.tan(camera.fov * Math.PI / 360) * 2 / window.innerHeight * 5.5)); } }
  for (; n < MARKS.dots.length; n++) MARKS.dots[n].visible = false;
}
/* The pencil (or the knife) is run along the square's blade: pressed on the line, drawn along it as far as the hand goes, lifted. The line is only where it went. A click without a
   drag leaves a short stroke, a tick. SB.pen: { p, k: the mark being drawn, f, fs: its face, lat: the axis across that face, s0: where it went down, moved }. */
const PEN = { pl: new THREE.Plane(), v: V3(0, 0, 0), n: V3(0, 0, 0) };
function penLat(p, f, fs, lat) {                              // where across its face, along the line, the pointer is
  PEN.n.set(0, 0, 0).setComponent(f, fs).applyQuaternion(p.mesh.quaternion); PEN.v.set(0, 0, 0).setComponent(f, fs * [p.hx, p.hy, p.hz][f]); p.mesh.localToWorld(PEN.v);
  PEN.pl.setFromNormalAndCoplanarPoint(PEN.n, PEN.v); ray.setFromCamera(mouse.ndc, camera); if (!ray.ray.intersectPlane(PEN.pl, PEN.v)) return null;
  const h = [p.hx, p.hy, p.hz][lat]; return clamp(p.mesh.worldToLocal(PEN.v).getComponent(lat), -h, h);
}
function penDown(p, pk, g, t) {                               // says whether the pencil went down; a dowel, an end grain face or Shift (to rub out) leaves it to markLine
  if (p.st.kind !== 'box' || mouse.shift) return false;
  const nl = pickN(pk).clone().applyQuaternion(MQ.copy(p.mesh.quaternion).invert()); if (Math.abs(nl.x) > 0.7) return false;
  const f = Math.abs(nl.y) >= Math.abs(nl.z) ? 1 : 2, fs = Math.sign(nl.getComponent(f)) || 1, lat = f === 1 ? 2 : 1, s = penLat(p, f, fs, lat); if (s == null) return false;
  addMark(p, g.tick ? { x: g.x, w: t.lw, from: g.tick.from, f, fs, xo: !p.marks.some(m => !m.kind && !m.along && Math.abs(m.x - g.x) < 0.03), s: [s, s] } : { x: g.x, w: t.lw, f, fs, s: [s, s] });
  SB.penTap = 0.07; SB.pen = { p, k: p.marks[p.marks.length - 1], f, fs, lat, s0: s, moved: false, side: (g.tick && g.tick.from ? g.tick.from : -1) * (SB.sqFlip ? -1 : 1) }; return true;
}
function penMove() {
  const pe = SB.pen; if (!pe || pe.p.gone) return; const s = penLat(pe.p, pe.f, pe.fs, pe.lat); if (s == null) return;
  pe.k.s[1] = s; if (Math.abs(s - pe.s0) > 0.15) pe.moved = true; pe.k.mesh.material.uniforms.uS.value.y = s;
}
function penUp() {
  const pe = SB.pen; SB.pen = null; if (!pe || pe.p.gone) return; const h = [pe.p.hx, pe.p.hy, pe.p.hz][pe.lat];
  if (!pe.moved) { pe.k.s = [clamp(pe.s0 - 0.6, -h, h), clamp(pe.s0 + 0.6, -h, h)]; pe.k.mesh.material.uniforms.uS.value.x = pe.k.s[0]; pe.k.mesh.material.uniforms.uS.value.y = pe.k.s[1]; }
  scratch();
}
