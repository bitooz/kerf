// Kerf · The tools' models: made in Blender (models/), packed into toolpack.js, unpacked and hung in their groups here.
'use strict';
/* The pack is a script of its own, asked for as the page starts, so the page can be read and the timber chosen before it is here.
   Until it arrives every tool is an empty group that already answers to its name; whenModels(fn) runs fn once the shapes are in. */
const MODEL = { ready: false, failed: false, tools: {}, mats: [], env: null, wait: [] };
const whenModels = fn => { if (MODEL.ready) fn(); else MODEL.wait.push(fn); };

/* What polished steel and brass have to reflect: a dim workshop with a window at the left, a skylight, a lamp and a pale bench below.
   It is made once for each renderer (the pictures in the tool chest are taken by a second one) and only the tools use it. */
function roomEnv(r) {
  const s = new THREE.Scene(), lit = (w, h, d, x, y, z, hex, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: C(hex).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  lit(40, 20, 40, 0, 0, 0, 0x9a938a, 1.15); lit(39, 0.1, 39, 0, 9.8, 0, 0xfff4e0, 0.75); lit(39, 0.1, 39, 0, -9.8, 0, 0xb08d60, 0.7); lit(30, 9, 0.1, 0, 3, -19.7, 0xb89668, 0.6);
  lit(0.1, 9, 15, -19.7, 3, 6, 0xfff0d8, 11); lit(13, 0.1, 9, -5, 9.6, 7, 0xffffff, 8); lit(5, 5, 0.1, 11, 5, 19.7, 0xffc98a, 6); lit(0.1, 6, 8, 19.7, 2, -6, 0xe8ecff, 2.2);
  const pm = new THREE.PMREMGenerator(r), t = pm.fromScene(s, 0.03).texture; pm.dispose(); s.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); return t;
}

/* ---------- unpacking. The layout is described at the top of models/pack.mjs */
window.__toolPack = async b64 => {
  try {
    const bin = atob(b64), raw = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
    const buf = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), base = 4 + hl;
    const pics = await Promise.all(head.imgs.map(([o, n, mime]) => { const im = new Image(); im.src = URL.createObjectURL(new Blob([new Uint8Array(buf, base + o, n)], { type: mime })); return im.decode().then(() => im); }));
    MODEL.env = roomEnv(renderer);
    const texs = {}, tex = (i, colour) => { if (i < 0) return null; const k = i + (colour ? 'c' : 'd'); if (!texs[k]) { const t = texs[k] = new THREE.Texture(pics[i]); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAXANI; if (colour) t.encoding = THREE.sRGBEncoding; t.needsUpdate = true; } return texs[k]; };
    MODEL.mats = head.mats.map(d => {
      // wood, cork and bristle are lit by the room's lamps already and take only a breath of its reflection, or they look moulded; lacquer and plastic need their shine
      const shine = d.m ? 1 : /^(japan|paint|plastic|horn|ink|rubber)/.test(d.n) ? 0.9 : 0.2;
      const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(d.c[0], d.c[1], d.c[2]), metalness: d.m, roughness: d.r, map: tex(d.col, true), roughnessMap: tex(d.orm), metalnessMap: d.mm ? tex(d.orm) : null,
        normalMap: tex(d.nor), envMap: MODEL.env, envMapIntensity: shine, vertexColors: true });
      m.name = d.n; if (m.normalMap) m.normalScale.set(d.ns, d.ns);
      if (d.a) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }     // a maker's mark: only its ink is there
      return m; });
    const B = new Uint8Array(buf);
    for (const name in head.tools) MODEL.tools[name] = head.tools[name].map(p => {
      let o = base + p.o; const v = p.v, n = p.i;                                      // every row holds differences: add them up as they are read
      const wide = () => { const a = new Uint16Array(v); let s = 0; for (let k = 0; k < v; k++) { s = (s + (B[o + k] | B[o + v + k] << 8)) & 65535; a[k] = s; } o += 2 * v; return a; };
      const byte = () => { const a = new Uint8Array(v); let s = 0; for (let k = 0; k < v; k++) { s = (s + B[o + k]) & 255; a[k] = s; } o += v; return a; };
      const P = [wide(), wide(), wide()], N = [byte(), byte(), byte()], U = [wide(), wide()], S = [byte(), byte(), byte()], I = new Uint16Array(n);
      { let s = 0; for (let k = 0; k < n; k++) { const z = B[o + k] | B[o + n + k] << 8; s += z & 1 ? -(z + 1) / 2 : z / 2; I[k] = s; } }
      const pos = new Float32Array(v * 3), nor = new Float32Array(v * 3), uv = new Float32Array(v * 2), col = new Float32Array(v * 3);
      for (let k = 0; k < v; k++) { for (let c = 0; c < 3; c++) { pos[k * 3 + c] = p.lo[c] + P[c][k] * p.q; nor[k * 3 + c] = (N[c][k] << 24 >> 24) / 127; col[k * 3 + c] = S[c][k] / 255; } uv[k * 2] = p.ulo[0] + U[0][k] * p.uq; uv[k * 2 + 1] = p.ulo[1] + U[1][k] * p.uq; }
      const geo = new THREE.BufferGeometry(); for (const [name, a, w] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) geo.setAttribute(name, new THREE.BufferAttribute(a, w)); geo.setIndex(new THREE.BufferAttribute(I, 1));
      geo.computeBoundingBox(); return { geo, mat: MODEL.mats[p.m], bit: p.bit, lo: geo.boundingBox.min.toArray(), hi: geo.boundingBox.max.toArray() }; });
    MODEL.ready = true; for (const n in tools) dress(n, tools[n]); restTools(); hangTools(); for (const f of MODEL.wait.splice(0)) f();
  } catch (e) { modelsFailed(e); }
};
function modelsFailed(e) { if (MODEL.ready || MODEL.failed) return; MODEL.failed = true; console.error('The models of the tools did not load.', e || ''); toast('The tools could not be drawn: their models did not load. Everything still works. Reload to try again.'); }
const PACK = 'toolpack.js';                                 // build.mjs adds the pack's fingerprint here, so that the copy online can be kept by browsers for good
{ const s = document.createElement('script'); s.src = (location.protocol === 'file:' ? '' : '/') + PACK; s.async = true; s.onerror = () => modelsFailed(); document.head.appendChild(s); }

/* A tool's meshes, hung in a group: its own (and its bit's, when it is a drill), or a new one for a copy that hangs on the wall. */
function dress(name, into) {
  const parts = MODEL.tools[name]; if (!parts) return null; const g = into || new THREE.Group();
  for (const p of parts) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = !p.mat.transparent; m.receiveShadow = true; ((p.bit && g.userData.bit) || g).add(m);
    if (into && name === 'zhuding' && /^bamboo/.test(p.mat.name)) { m.userData.loose = true; m.visible = false; } }       // the pegs lying beside the little mallet are for its picture in the chest: in the hand it is the mallet alone
  return g;
}
const modelBox = name => { const b = new THREE.Box3(); for (const p of MODEL.tools[name] || []) { b.expandByPoint(VM.set(p.lo[0], p.lo[1], p.lo[2])); b.expandByPoint(VM.set(p.hi[0], p.hi[1], p.hi[2])); } return b; }, VM = new THREE.Vector3();

/* Where the lesson's tools lie on the bench depends on how thick each really is, and the steel rule gets its body. */
function restTools() {
  const lie = (name, y) => { const u = tools[name].userData; if (u.t[1] === u.home[1]) u.t[1] = y; u.home[1] = y; };
  if (MODEL.tools.saw) lie('saw', modelBox('saw').max.x + 0.02);                      // on its side: its half thickness above the bench
  if (MODEL.tools.drill) lie('drill', modelBox('drill').max.x + 0.02);                // standing on its battery, which is the far end of the grip
  if (MODEL.tools.pencil) lie('pencil', modelBox('pencil').max.z + 0.02);            // on its broad face
  const r = dress('rulet'); if (r) { r.rotation.x = Math.PI / 2; r.position.z = -0.1; rule.add(r); rule.material.visible = false; }   // the rule is laid about as a flat sheet facing +Z: the model lies on its back in it
}

/* The pegboard: a saw, a try square, a row of chisels, a mallet and two clamps. Put out of sight with the board when the view goes round behind. */
function hangTools() {
  const hang = (name, x, y, z, rx, ry, rz, k) => { const g = dress(name); if (!g) return; g.rotation.order = 'ZYX'; g.rotation.set(rx, ry, rz); g.position.set(x, y, z); if (k) g.scale.setScalar(k); g.visible = !cam.behind; scene.add(g); backWall.push(g); };
  const W = -59.7;                                                                     // the face of the board
  hang('saw', -80, 86, W + 1.4, 0, Math.PI / 2, -0.1);
  hang('trysquare', -32, 100, W + 1, 0, 0, 0);
  for (let i = 0; i < 5; i++) hang('chisel', 6 + i * 7.5, 82, W + 1.6, 0, 0, 0.55, 0.82 + i * 0.07);
  hang('mallet', 60, 98, W - 2.3, Math.PI / 2, 0, 0);
  hang('clamp', 84, 70, W + 0.5, 0, 0, 0); hang('clamp', 103, 70, W + 0.5, 0, 0, 0);
}
