// Kerf · Where a saw will cut, drawn on the wood: the line its blade will follow round every face you can see, down to the depth it will reach.
'use strict';
/* A saw's cut is a plane through the part, from the face it goes in by down to a depth: right through, to a line, or as far as a dozuki's spine lets it. Before and while it is
   sawn, the line where that plane meets the surface of the wood is drawn on every face that looks toward you: across the top, down the near face, on the ends when it runs
   along the grain, round a dowel. It is drawn over everything, the saw too (only on faces turned to the eye, so it is not seen through the wood), three pixels wide in a dark
   rim, so that it reads on pale wood and dark. What is sawn already is paler; where the cut stops short of going through, a short bar across the face marks its floor.
   The cut is given in the part's own frame: N·x = s0 its plane, e the way in (out of the face it enters), D how deep it goes from the top, done how deep it is sawn. */
const CUTL = { mesh: null, halo: null, pts: [], cols: [], res: new THREE.Vector2(1, 1) };
const CUTV = 'attribute vec3 b; attribute vec2 sd; attribute vec3 col; uniform vec2 res; uniform float w; varying vec3 vC;\n' +
  'void main() { vC = col; mat4 m = projectionMatrix * modelViewMatrix; vec4 A = m * vec4(position, 1.0), B = m * vec4(b, 1.0);\n' +
  '  vec2 a = A.xy / A.w * res, c = B.xy / B.w * res, d = normalize(c - a + vec2(1e-6)), n = vec2(-d.y, d.x);\n' +      /* the segment's way on the screen, and square to it: the line is a quad that far either side, a little past each end */
  '  gl_Position = A + vec4((n * sd.x - d * 0.5) * w / res * A.w, 0.0, 0.0); }';
const CUTF = 'varying vec3 vC; uniform float al; void main() { gl_FragColor = vec4(vC, al); }';
function cutMat(w, al) { return new THREE.ShaderMaterial({ vertexShader: CUTV, fragmentShader: CUTF, uniforms: { res: { value: CUTL.res }, w: { value: w }, al: { value: al } }, depthTest: false, depthWrite: false, transparent: true }); }
{ const g = new THREE.BufferGeometry(); CUTL.halo = new THREE.Mesh(g, cutMat(7, 0.75)); CUTL.mesh = new THREE.Mesh(g, cutMat(3, 1)); for (const m of [CUTL.halo, CUTL.mesh]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 30; scene.add(m); } CUTL.mesh.renderOrder = 31; }
const CUTC = { go: [1, 0.36, 0.16], sawn: [1, 0.86, 0.66], floor: [1, 0.36, 0.16], rim: [0.07, 0.05, 0.03] };
function cutClear() { CUTL.mesh.visible = CUTL.halo.visible = false; }
function cutShow(p, N, s0, e, D, done) {
  const P = [], C = [], top = sawHalf(p, e), floor = top - D, cut = top - done, m = p.mesh.matrixWorld, cam = p.mesh.worldToLocal(camera.position.clone()), h = [p.hx, p.hy, p.hz];
  const seg = (a, b, col) => { P.push(a, b); C.push(col); }, ed = v => v[0] * e.x + v[1] * e.y + v[2] * e.z, lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  for (const q of partSkin(p)) {
    const nn = q.n, v0 = q.v[0];
    if ((cam.x - v0[0]) * nn[0] + (cam.y - v0[1]) * nn[1] + (cam.z - v0[2]) * nn[2] <= 0) continue;                       // a face turned away from the eye: the line on it would be seen through the wood
    const d = q.v.map(v => v[0] * N.x + v[1] * N.y + v[2] * N.z - s0), hit = [];
    for (let i = 0; i < q.v.length; i++) { const j = (i + 1) % q.v.length; if ((d[i] < 0) !== (d[j] < 0)) hit.push(lerp3(q.v[i], q.v[j], d[i] / (d[i] - d[j]))); }
    if (hit.length < 2) continue; let [a, b] = hit, ea = ed(a), eb = ed(b); if (ea < eb) { [a, b] = [b, a]; [ea, eb] = [eb, ea]; }   // a above b, the way in
    if (ea < floor - 1e-4) continue; if (eb < floor) { b = lerp3(a, b, (ea - floor) / (ea - eb)); eb = floor;                   // stopped short of going through: down to the floor, and a bar across the face there
      const fd = [nn[1] * e.z - nn[2] * e.y, nn[2] * e.x - nn[0] * e.z, nn[0] * e.y - nn[1] * e.x], fl = Math.hypot(fd[0], fd[1], fd[2]), r = Math.min(0.9, Math.max(h[0], h[1], h[2]) * 0.15);
      if (fl > 1e-3) seg([b[0] - fd[0] / fl * r, b[1] - fd[1] / fl * r, b[2] - fd[2] / fl * r], [b[0] + fd[0] / fl * r, b[1] + fd[1] / fl * r, b[2] + fd[2] / fl * r], CUTC.floor); }
    if (cut < ea - 1e-4 && cut > eb + 1e-4) { const k = lerp3(a, b, (ea - cut) / (ea - eb)); seg(a, k, CUTC.sawn); seg(k, b, CUTC.go); }      // sawn so far, and still to saw
    else seg(a, b, done > 1e-3 && cut <= eb + 1e-4 ? CUTC.sawn : CUTC.go);      // nothing is sawn before the first stroke, the line across the top included
  }
  cutDraw(p, P, C);
}
function cutDraw(p, P, C) {                                  // segments in the part's frame, two points each, and a colour each: drawn as thick lines in a dark rim
  if (!P.length) { cutClear(); return; } const m = p.mesh.matrixWorld;
  const n = P.length / 2, pos = new Float32Array(n * 12), oth = new Float32Array(n * 12), sd = new Float32Array(n * 8), col = new Float32Array(n * 12), idx = [];
  for (let i = 0; i < n; i++) { const A = P[2 * i], B = P[2 * i + 1], c = C[i];
    [[A, B, 1], [A, B, -1], [B, A, 1], [B, A, -1]].forEach(([u, w, sg], k) => { const o = i * 4 + k; pos.set(u, o * 3); oth.set(w, o * 3); sd.set([sg, 0], o * 2); col.set(c, o * 3); });
    const o = i * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('b', new THREE.BufferAttribute(oth, 3)); g.setAttribute('sd', new THREE.BufferAttribute(sd, 2));
  g.setAttribute('col', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  const hc = new Float32Array(n * 12); for (let i = 0; i < n * 4; i++) hc.set(CUTC.rim, i * 3); const gh = g.clone(); gh.setAttribute('col', new THREE.BufferAttribute(hc, 3));
  CUTL.mesh.geometry.dispose(); CUTL.halo.geometry.dispose(); CUTL.mesh.geometry = g; CUTL.halo.geometry = gh;
  for (const M of [CUTL.mesh, CUTL.halo]) { M.matrixAutoUpdate = false; M.matrix.copy(m); M.matrixWorld.copy(m); M.visible = true; }
  CUTL.res.set(renderer.domElement.width / renderer.getPixelRatio() / 2, renderer.domElement.height / renderer.getPixelRatio() / 2);
}
/* A coping saw's, a mawashibiki's or a wire saw's line: the outline marked on the face (ax, sg; at s), drawn the same way, the part sawn already (prog, along the line)
   paler; and where the line runs out to an edge, the cut down through the wood there, on the side faces you can see. */
function cutPath(p, ax, sg, s, pts, closed, prog) {
  const [iu, iv] = UV[ax], h = [p.hx, p.hy, p.hz], cam = p.mesh.worldToLocal(camera.position.clone()), P = [], C = [], at = (u, v, w) => { const l = [0, 0, 0]; l[ax] = w; l[iu] = u; l[iv] = v; return l; };
  const sees = (i, sgn, w) => (cam.getComponent(i) - sgn * h[i]) * sgn > 0, top = sees(ax, sg, s), n = pts.length + (closed ? 1 : 0); let run = 0;
  for (let k = 1; k < n; k++) { const a = pts[k - 1], b = pts[k % pts.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]), col = prog != null && run + d <= prog + 1e-6 ? CUTC.sawn : CUTC.go;
    if (top) { if (prog != null && run < prog && run + d > prog) { const t = (prog - run) / d, m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; P.push(at(a[0], a[1], s), at(m[0], m[1], s)); C.push(CUTC.sawn); P.push(at(m[0], m[1], s), at(b[0], b[1], s)); C.push(CUTC.go); }
      else { P.push(at(a[0], a[1], s), at(b[0], b[1], s)); C.push(col); } }
    run += d; }
  for (const q of pts) for (const [i, c] of [[iu, q[0]], [iv, q[1]]]) if (Math.abs(c) >= h[i] - 0.02 && sees(i, Math.sign(c))) { P.push(at(q[0], q[1], s), at(q[0], q[1], -s)); C.push(CUTC.go); }      // down through the wood where the line meets an edge
  cutDraw(p, P, C);
}
/* Lengths a saw leaves, as they are read: to the millimetre (a 0.5 mm kerf would otherwise give 22.975 cm). */
const cm1 = cm => String(Math.round(cm * 10) / 10), mm1 = cm => String(Math.round(cm * 10));
/* The cut a saw is in, or is held over: from sawFrame (07d-saw.js), as deep as it will go. */
function sawCut(p, x, a, rip, e, t, done, stop) {
  const { N, O } = sawFrame(p, x, a, rip, e), D = rip === 'down' ? stop : Math.min(sawHalf(p, e) * 2, t && t.spine ? t.spine : Infinity) + 0.01;
  cutShow(p, N, N.dot(O), e, D, done || 0);
}
