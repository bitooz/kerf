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
  const s = Math.min(0.9, latOf(p, k) - 0.2), u = k.x - k.from * (s + 0.9 + Math.abs(Math.tan(k.t || 0)) * s);      // clear of a line drawn at an angle return strokes(p, k, [u - s, -s, u + s, s], [u - s, s, u + s, -s]);
}
const bareTicks = p => p.marks.filter(m => m.kind === 1 && !p.marks.some(q => !q.kind && !q.along && Math.abs(q.x - m.x) < 0.03));   // crow's feet with no line squared across them yet
function tickNear(p, l, raw, px) {                           // the bare crow's foot within that many pixels of where the pointer is along the part
  let best = null, bd = px / pxPerCm(p, l, 0); for (const m of bareTicks(p)) { const d = Math.abs(m.x - raw); if (d < bd) { bd = d; best = m; } } return best;
}
const ML = V3(0, 0, 0), MC = V3(0, 0, 0), MQ = new THREE.Quaternion(), MB = new THREE.Matrix4();
function markAim(p, pk, a) {                                 // where the pencil's line across a part will go: through a crow's foot if one is near, else where the pointer is. { x, tick, line: a line already there, which a click rubs out, t }
  a = a || 0; const x = aimX(p, pk.point, a, 0); if (x == null) return null; const l = p.mesh.worldToLocal(ML.copy(pk.point)), fine = SB.fine != null && SB.fineP === p, tick = fine || p.st.kind !== 'box' ? null : tickNear(p, l, l.x, 12);
  let line = null, bd = tick ? 0 : fine ? 0.05 : Math.max(0.3, 6 / pxPerCm(p, l, 0)); for (const m of p.marks) { if (m.along || m.kind) continue; const d = fine ? Math.abs(m.x - x) + Math.abs((m.t || 0) - a) : Math.abs(l.x - Math.tan(m.t || 0) * l.z - m.x); if (d < bd) { bd = d; line = m; } }      // a line at an angle is near where the pointer is along it
  const at = tick ? tick.x - Math.tan(a) * (tick.f === 2 ? 0 : tick.lz) : line ? line.x : x; if (at !== x) SB.hx = at; return { x: at, tick, line, t: line ? line.t || 0 : a };      // at an angle through the point of the crow's foot
}
function markLine(p, g, t) {                                 // the pencil's click where no stroke is drawn: a dowel's side takes a whole line, round it or along it. Shift-clicking a line rubs it out, and an across line's crow's foot with it
  if (g.line && !mouse.shift) { toast('That line is drawn already. Shift-click it to rub it out.'); return false; }      // a second click on a line is a slip of the hand far more often than an eraser
  const i = g.line ? p.marks.indexOf(g.line) : -1;
  if (i >= 0) { const x0 = p.marks[i].x, along = p.marks[i].along; for (let j = p.marks.length - 1; j >= 0; j--) { const m = p.marks[j]; if (j === i || (!along && !m.along && m.kind === 1 && Math.abs(m.x - x0) < 0.03)) { p.mesh.remove(m.mesh); p.marks.splice(j, 1); } } return true; }
  if (mouse.shift) return false;
  if (g.ax) { if (!g.side) return false; addMark(p, { along: true, z: g.v, w: t.lw }); }      // along a dowel, at the angle round it pointed at
  else addMark(p, g.tick ? { x: g.v, w: t.lw, from: g.tick.from, f: g.tick.f, fs: g.tick.fs, xo: 1 } : { x: g.v, w: t.lw });
  SB.mflip = false; renderOpts(); return true;
}
/* ---------- Any line a woodworker marks, on whatever it is pointed at. A line lies in a plane square to one of the part's axes, ax: 0 across the part (at x); 2 along it at a
   distance across (z); 1 along it at a height (y). The pencil or the knife draws on the face pointed at: against the square on a face the stock had; on a sawn or a rounded
   surface (oc), where there is no straight edge to hold a square to, along a rule laid on it or freehand. Which way the line runs follows the way you look, as the saw's line
   does (sawAlong): across the part, or along it when you look along it; on an end, whichever of its two ways runs more away from you. C draws the other way, for the next
   line (SB.mflip); Shift-C puts the square on the other side. */
const MW = V3(0, 0, 0), NOART = 'This surface was made by a saw or a chisel, and Kerf can\'t paint, carve, burn or letter those yet. Work on one of the wood\'s original faces.';
function markFace(p, pk) {                                    // the face pointed at: f the axis nearest its normal, fs which way; oc: not a face the stock had; side: a dowel's round side
  const nl = pickN(pk).clone().applyQuaternion(MQ.copy(p.mesh.quaternion).invert()), l = p.mesh.worldToLocal(V3(0, 0, 0).copy(pk.point)), a = [Math.abs(nl.x), Math.abs(nl.y), Math.abs(nl.z)], h = [p.hx, p.hy, p.hz];
  let f = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2; const round = p.st.kind !== 'box', ix = p.skin && p.mesh.geometry.userData.poly, q = ix && pk.faceIndex != null ? p.skin[ix[pk.faceIndex]] : null;
  const oc = !round && (q ? !(q.pl && q.pl.stock) : !(a[f] > 0.98 && Math.abs(l.getComponent(f)) > h[f] - 0.02));      // the solid knows which of its faces the timber had (04-solid.js)
  if (oc) { const v = p.mesh.worldToLocal(V3(0, 0, 0).copy(camera.position)).sub(l).normalize(), w = a.map((x, i) => x + 0.5 * Math.abs(v.getComponent(i))); f = w[0] >= w[1] && w[0] >= w[2] ? 0 : w[1] >= w[2] ? 1 : 2; }      // a curved sawn surface (a rim cut round): the side of it that faces you
  return { f, fs: Math.sign(nl.getComponent(f)) || 1, l, round, side: round && f !== 0, oc };
}
function markWay(p, F) {
  const c = MW.copy(eyeWay(p)); c.setComponent(F.f, 0); const l = c.length(); let ax;
  if (F.f !== 0) { ax = l > 1e-3 && Math.abs(c.x) > 0.8 * l ? 3 - F.f : 0; if (SB.mflip) ax = ax ? 0 : 3 - F.f; }      // across, unless you look within about 37° of along it
  else { ax = Math.abs(c.z) >= Math.abs(c.y) ? 1 : 2; if (SB.mflip) ax = 3 - ax; }                                          // on an end: the line that runs away from you
  return ax;
}
function markAt(p, pk) {                                      // where the pencil's line goes: { ax, v: where along that axis, f, fs, lat: the axis it runs along on the face, oc, tick, line }
  const F = markFace(p, pk), ax = markWay(p, F), g = Object.assign({ ax, lat: 3 - ax - F.f }, F); SB.lineNow = ax ? 'along' : 'across';
  if (ax === 0) { const m = markAim(p, pk, F.f === 1 && !F.round && !F.oc ? SAW_ANGLES[SB.mang] * Math.PI / 180 : 0); return m ? Object.assign(g, m, { v: m.x }) : null; }      // at the angle set ([ ]), on a board's wide face: a bevel's line
  if (F.side) { g.v = roundAngle(p, pk.point); g.line = p.marks.find(m => m.along && !m.kind && !m.s && Math.abs(m.z - g.v) < 0.05) || null; return g; }
  const h = [p.hx, p.hy, p.hz][ax], fine = SB.fine != null && SB.fineP === p; if (h < 0.1) return null;
  g.v = clamp(fine ? SB.fine : snap(F.l.getComponent(ax)), -h + 0.05, h - 0.05); SB.hx = g.v; SB.fineP = p; const a = ax === 1 ? 1 : 2, bd = fine ? 0.05 : Math.max(0.3, 6 / pxPerCm(p, F.l, ax));
  g.line = p.marks.find(m => m.along && !m.kind && (m.a || 2) === a && Math.abs(m.z - g.v) < bd) || null; if (g.line) { g.v = g.line.z; SB.hx = g.v; } return g;
}
function markPrev(p, g, lw) {                                 // the line, shown where it will be drawn before the pencil goes down
  const h = [p.hx, p.hy, p.hz], sz = [h[0] * 2, h[1] * 2 + 0.04, h[2] * 2 + 0.04], at = [0, 0, 0], ry = !g.ax && g.t ? g.t : 0; sz[g.ax] = lw; at[g.ax] = g.v; if (g.f === 0) { sz[0] = 0.04; at[0] = g.fs * h[0]; } if (ry) sz[2] /= Math.cos(ry);
  showPrev(ghostLine, p, at[0], at[1], at[2], sz[0], sz[1], sz[2], ry);      // turned with a line at an angle
}
const markSays = (p, g) => {                                  // the reading over it: where the line is, and what C does
  const h = [p.hx, p.hy, p.hz][g.ax], ang = g.ax === 0 && g.t ? Math.round(Math.abs(g.t) * 1800 / Math.PI) / 10 : 0, what = g.ax === 0 ? 'across' + (ang ? ' at ' + ang + '°' : '') + ', ' + cmS(g.v + p.hx) + ' cm from one end and ' + cmS(p.hx - g.v) + ' cm from the other' + (ang ? ' (measured along its middle)' : '') : g.side ? 'along it here' : (g.f === 0 ? 'across the end, ' : 'along the grain, ') + mm2(g.v + h) + ' mm from one ' + (g.ax === 2 ? 'edge' : 'face') + ' and ' + mm2(h - g.v) + ' mm from the other';
  return (g.line ? 'Your line is here, ' + what + '. Shift-click rubs it out.' : (g.side ? 'Click to draw a line ' : !g.ax && !g.oc && !ang ? 'Drag along the square to draw a line ' : ang ? 'Drag along the bevel to draw a line ' : 'Drag to draw a line ') + what + '.') + (g.oc && !g.line ? ' On sawn wood it is drawn along a rule.' : '') + ' Press\u00a0C to draw it ' + (g.f === 0 ? 'the other way' : g.ax ? 'across' : 'along the grain') + ' instead.' + (g.ax === 0 && g.f === 1 && !g.round && !g.oc && !g.line ? ' [ and ] set ' + (ang ? 'its angle (0° is square).' : 'an angle.') : '');
};
/* The ink line and the gauge: a line along the part. The ink line is snapped on the face it is pointed at; the gauge's fence runs along a flat face and its pin scribes the face
   pointed at (a board's face, its edge, the rim of a piece cut round), at its distance from that fence; on an end it scribes across the end, from the nearer face. */
function fenceOn(p, ax, sg) {                                // is the face the gauge's fence runs along still there, straight, for a few cm of the part's length? (a disc cut from a board has lost its edges)
  if (!p.skin || !p.spl) return true; const pl = p.spl[ax * 2 + (sg > 0 ? 0 : 1)]; let lo = Infinity, hi = -Infinity;
  for (const q of p.skin) if (q.pl === pl) for (const v of q.v) { lo = Math.min(lo, v[0]); hi = Math.max(hi, v[0]); } return hi - lo >= 2;
}
const NOFLAT = 'The gauge slides along a straight side, and this side has been cut away. Mark it with the pencil and a rule instead, or gauge from a side that is still straight.';
const gaugeWide = w => 'The gauge is set to ' + dim(SB.gauge) + ' mm, but this is only ' + dim(w) + ' mm across. Press\u00a0[ to set it smaller.';
function alongAt(p, pk, t) {
  const F = markFace(p, pk), h = [p.hx, p.hy, p.hz];
  if (F.side) return t.gauge ? { bad: NOFENCE } : { z: roundAngle(p, pk.point), a: 2, round: true };
  if (F.f === 0) { if (!t.gauge) return { bad: 'An ink line runs along the length of a part. Point at one of its long faces.' }; if (F.round) return { bad: NOFENCE };
    let ax = h[1] - Math.abs(F.l.y) < h[2] - Math.abs(F.l.z) ? 1 : 2; if (SB.gauge > h[ax] * 2 - 0.2) ax = 3 - ax; if (SB.gauge > h[ax] * 2 - 0.2) return { bad: gaugeWide(h[ax] * 2) };      // from the nearer face, or the other if it is too narrow there
    const r = 3 - ax, sg = F.l.getComponent(ax) >= 0 ? 1 : -1; if (!fenceOn(p, ax, sg)) return { bad: NOFLAT };
    return { z: sg * (h[ax] - SB.gauge), a: ax, from: sg, f: 0, fs: F.fs, s: [-h[r], h[r]], oc: F.oc }; }
  const ax = 3 - F.f;
  if (t.gauge) { if (SB.gauge > h[ax] * 2 - 0.2) return { bad: gaugeWide(h[ax] * 2) }; const sg = F.l.getComponent(ax) >= 0 ? 1 : -1; if (!fenceOn(p, ax, sg)) return { bad: NOFLAT }; return { z: sg * (h[ax] - SB.gauge), a: ax, from: sg, oc: F.oc }; }
  const z = ax === 2 && !F.oc ? aimZ(p, pk.point) : clamp(snap(F.l.getComponent(ax)), -h[ax] + 0.05, h[ax] - 0.05); return z == null ? { bad: 'Too narrow to draw a line along.' } : { z, a: ax, oc: F.oc };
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
function penAt(p, f, d, r) {                                  // where along the line, r, the pointer is: on the plane of the face drawn on (f, at d)
  PEN.n.set(0, 0, 0).setComponent(f, 1).applyQuaternion(p.mesh.quaternion); PEN.v.set(0, 0, 0).setComponent(f, d); p.mesh.localToWorld(PEN.v);
  PEN.pl.setFromNormalAndCoplanarPoint(PEN.n, PEN.v); ray.setFromCamera(mouse.ndc, camera); if (!ray.ray.intersectPlane(PEN.pl, PEN.v)) return null;
  const h = [p.hx, p.hy, p.hz][r]; return clamp(p.mesh.worldToLocal(PEN.v).getComponent(r), -h, h);
}
function penDown(p, pk, g, t) {                               // says whether the pencil went down; a dowel's side or Shift (to rub out) leaves it to markLine
  if (mouse.shift || g.side) return false;
  const h = [p.hx, p.hy, p.hz], d = g.oc ? g.l.getComponent(g.f) : g.fs * h[g.f], s = penAt(p, g.f, d, g.lat); if (s == null) return false;
  const k = g.ax ? { along: true, a: g.ax === 1 ? 1 : 2, z: g.v } : g.tick ? { x: g.v, t: g.t, from: g.tick.from, xo: !p.marks.some(m => !m.kind && !m.along && Math.abs(m.x - g.v) < 0.03) } : { x: g.v, t: g.t };
  addMark(p, Object.assign(k, { w: t.lw, f: g.f, fs: g.fs, s: [s, s], oc: g.oc })); SB.mflip = false; renderOpts();
  SB.penTap = 0.07; SB.pen = { p, k: p.marks[p.marks.length - 1], ax: g.ax, f: g.f, fs: g.fs, d, lat: g.lat, sq: !g.ax && !g.oc && !g.t, s0: s, moved: false, side: (g.tick && g.tick.from ? g.tick.from : -1) * (SB.sqFlip ? -1 : 1) }; return true;
}
function penMove() {
  const pe = SB.pen; if (!pe || pe.p.gone) return; const s = penAt(pe.p, pe.f, pe.d, pe.lat); if (s == null) return;
  pe.k.s[1] = s; if (Math.abs(s - pe.s0) > 0.15) pe.moved = true; pe.k.mesh.material.uniforms.uS.value.y = s;
}
function penUp() {
  const pe = SB.pen; SB.pen = null; if (!pe || pe.p.gone) return; const h = [pe.p.hx, pe.p.hy, pe.p.hz][pe.lat];
  if (!pe.moved) { pe.k.s = [clamp(pe.s0 - 0.6, -h, h), clamp(pe.s0 + 0.6, -h, h)]; pe.k.mesh.material.uniforms.uS.value.x = pe.k.s[0]; pe.k.mesh.material.uniforms.uS.value.y = pe.k.s[1]; }
  scratch();
}
