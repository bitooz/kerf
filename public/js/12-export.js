// Kerf · Export to GLB, OBJ and FBX.
'use strict';
/* ---- the bench as plain triangles: an object for each part, and in it a set of triangles for each material */
function benchMeshes(bake) {                                 // bake: stain goes into the picture itself, for formats that will not tint a picture
  selGlow([]);                                               // the picked-out part's amber pulse is not its colour
  const mats = [], texs = [], mKey = new Map(), tKey = new Map(), objs = [], safe = s => s.replace(/×/g, 'x').replace(/Ø/g, 'd').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const tex = (key, name, canvas, alpha) => { if (!tKey.has(key)) { tKey.set(key, texs.length); texs.push({ name: safe(name), canvas, alpha }); } return tKey.get(key); };
  const mat = (key, make) => { if (!mKey.has(key)) { mKey.set(key, mats.length); const m = make(); m.name = safe(m.name); mats.push(m); } return mKey.get(key); };
  const tinted = (img, q) => { const c = document.createElement('canvas'); c.width = Math.min(1024, img.width); c.height = Math.max(1, Math.round(img.height * c.width / img.width)); const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(' + q.map(v => Math.round(v * 255)).join(',') + ')'; g.fillRect(0, 0, c.width, c.height); return c; };
  const flat = c => { const k = document.createElement('canvas'); k.width = k.height = 8; const g = k.getContext('2d'); g.fillStyle = '#' + c.clone().convertLinearToSRGB().getHexString(); g.fillRect(0, 0, 8, 8); return k; };
  const wood = (p, m, kind) => { const c = m.color, hex = c.getHexString(), ro = r3(m.roughness), fn = FINS[p.fin][0].replace(/[^A-Za-z ]/g, '').trim();
    if (!m.map && !bake) return mat('c' + hex + ro, () => ({ name: fn + ' ' + kind, col: [c.r, c.g, c.b], rough: ro, tex: -1, alpha: false }));
    if (!m.map) return mat('c' + hex + ro, () => ({ name: fn + ' ' + kind, col: [1, 1, 1], rough: ro, tex: tex('c' + hex, fn + ' ' + kind + ' ' + hex, flat(c), false), alpha: false }));   // a plain colour goes out as a small picture: programs disagree about what a bare colour number means
    if (!bake) return mat(p.sp + kind + hex + ro, () => ({ name: p.sp + ' ' + kind + ' ' + fn, col: [c.r, c.g, c.b], rough: ro, tex: tex(p.sp + kind, p.sp + ' ' + kind, m.map.image, false), alpha: false }));
    const s = c.clone().convertLinearToSRGB(), q = [s.r, s.g, s.b].map(v => Math.round(v * 16) / 16), qk = q.map(v => v * 16).join('.');
    return mat(p.sp + kind + qk, () => ({ name: p.sp + ' ' + kind + ' ' + fn + ' ' + qk, col: [1, 1, 1], rough: ro, tex: tex(p.sp + kind + qk, p.sp + ' ' + kind + ' ' + qk, tinted(m.map.image, q), false), alpha: false })); };
  const v = V3(0, 0, 0), n = V3(0, 0, 0), nm = new THREE.Matrix3();
  const take = (geo, start, count, mx, lift) => {            // some of a geometry's triangles as lists of their own, moved by mx and lifted off the surface along the normal
    const ix = geo.index ? geo.index.array : null, P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, seen = new Map(), pos = [], nor = [], uv = [], idx = []; if (mx) nm.getNormalMatrix(mx);
    for (let i = start; i < start + count; i++) { const a = ix ? ix[i] : i; let b = seen.get(a);
      if (b === undefined) { b = pos.length / 3; seen.set(a, b); v.fromBufferAttribute(P, a); n.fromBufferAttribute(N, a); if (mx) { v.applyMatrix4(mx); n.applyMatrix3(nm); } if (n.lengthSq() < 1e-10) n.set(0, 1, 0); n.normalize(); if (lift) v.addScaledVector(n, lift);
        pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push(U ? U.getX(a) : 0, U ? U.getY(a) : 0); } idx.push(b); }
    return { pos, nor, uv, idx }; };
  const all = (m, lift) => { m.updateMatrix(); const g = m.geometry; return take(g, 0, g.index ? g.index.count : g.attributes.position.count, m.matrix, lift); };
  SB.pieces.forEach((p, i) => { const g = p.mesh.geometry, ms = p.mesh.material, by = new Map(), box = p.st.kind === 'box';
    const o = { name: safe('part ' + String(i + 1).padStart(2, '0') + ' ' + (box ? 'board ' : 'dowel ') + p.st.short + ' ' + dim(p.L) + 'mm ' + p.sp), pos: p.mesh.position.clone(), quat: p.mesh.quaternion.clone().normalize(), groups: [] };
    for (const gr of g.groups) { const m = ms[gr.materialIndex], mi = wood(p, m, m === p.long ? 'long' : 'end'); let t = by.get(mi); if (!t) by.set(mi, t = { mat: mi, pos: [], nor: [], uv: [], idx: [] });
      const k = take(g, gr.start, gr.count), base = t.pos.length / 3; for (const a of k.pos) t.pos.push(a); for (const a of k.nor) t.nor.push(a); for (const a of k.uv) t.uv.push(a); for (const a of k.idx) t.idx.push(a + base); }
    for (const t of by.values()) o.groups.push(t);
    for (const key in p.art) { const L = p.art[key]; if (!L.mesh.visible || !layerPng(L, false)) continue; const nmn = 'paint ' + (i + 1) + ' ' + (key === 'w' ? 'round' : 'xyz'[+key[0]] + (key[1] === '+' ? 'p' : 'n'));
      o.groups.push(Object.assign({ mat: mat('a' + p.id + key, () => ({ name: nmn, col: [1, 1, 1], rough: r3(L.mesh.material.roughness), tex: tex('a' + p.id + key, nmn, L.cv, true), alpha: true })) }, all(L.mesh, 0.02))); }
    for (const n of p.nails) { n.mesh.updateMatrix(); for (const m of n.mesh.children) { m.updateMatrix(); const c = m.material.color, key = 'nail' + n.t, nm = NAILN[n.t], ro = r3(m.material.roughness), g = m.geometry;
      o.groups.push(Object.assign({ mat: mat(key, () => bake ? { name: nm, col: [1, 1, 1], rough: ro, tex: tex(key, nm, flat(c), false), alpha: false } : { name: nm, col: [c.r, c.g, c.b], rough: ro, tex: -1, alpha: false }) }, take(g, 0, g.index ? g.index.count : g.attributes.position.count, M4.multiplyMatrices(n.mesh.matrix, m.matrix), 0))); } }
    for (const h of p.holes) for (const m of [h.mesh, h.exit]) if (m && m.visible) o.groups.push(Object.assign({ mat: mat('hole', () => ({ name: 'hole', col: [1, 1, 1], rough: 1, tex: tex('hole', 'hole', holeTex.image, true), alpha: true })) }, all(m, 0.03)));
    objs.push(o); });
  return { objs, mats, texs };
}
async function encodeTex(t) { const type = t.alpha ? 'image/png' : 'image/jpeg', blob = await new Promise(res => t.canvas.toBlob(res, type, 0.9)); t.bytes = new Uint8Array(await blob.arrayBuffer()); t.mime = type; t.file = t.name + (t.alpha ? '.png' : '.jpg'); }
const joinBytes = list => { let n = 0; for (const b of list) n += b.length; const out = new Uint8Array(n); let o = 0; for (const b of list) { out.set(b, o); o += b.length; } return out; };
const srgb = c => { const k = new THREE.Color(c[0], c[1], c[2]).convertLinearToSRGB(); return [k.r, k.g, k.b]; };

/* ---- GLB: one file, metres, a node for each part with its own position and turn */
async function makeGlb() {
  const sc = benchMeshes(false); await Promise.all(sc.texs.map(encodeTex)); const chunks = [], views = [], acc = []; let off = 0;
  const view = (b, target) => { const pad = (4 - off % 4) % 4; if (pad) { chunks.push(new Uint8Array(pad)); off += pad; } const u = new Uint8Array(b.buffer, b.byteOffset, b.byteLength), w = { buffer: 0, byteOffset: off, byteLength: u.length }; if (target) w.target = target; views.push(w); chunks.push(u); off += u.length; return views.length - 1; };
  const accessor = (arr, type, comp, target, range) => { const size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type], a = { bufferView: view(arr, target), componentType: comp, count: arr.length / size, type };
    if (range) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < arr.length; i++) { lo[i % 3] = Math.min(lo[i % 3], arr[i]); hi[i % 3] = Math.max(hi[i % 3], arr[i]); } a.min = lo; a.max = hi; } acc.push(a); return acc.length - 1; };
  const meshes = [], nodes = [];
  for (const o of sc.objs) { const prims = o.groups.map(g => { const pos = new Float32Array(g.pos.length), uv = new Float32Array(g.uv.length); for (let i = 0; i < pos.length; i++) pos[i] = g.pos[i] * 0.01; for (let i = 0; i < uv.length; i += 2) { uv[i] = g.uv[i]; uv[i + 1] = 1 - g.uv[i + 1]; }
      const big = pos.length / 3 > 65535; return { attributes: { POSITION: accessor(pos, 'VEC3', 5126, 34962, true), NORMAL: accessor(new Float32Array(g.nor), 'VEC3', 5126, 34962), TEXCOORD_0: accessor(uv, 'VEC2', 5126, 34962) }, indices: accessor(big ? new Uint32Array(g.idx) : new Uint16Array(g.idx), 'SCALAR', big ? 5125 : 5123, 34963), material: g.mat }; });
    meshes.push({ name: o.name, primitives: prims }); nodes.push({ name: o.name, mesh: meshes.length - 1, translation: [o.pos.x * 0.01, o.pos.y * 0.01, o.pos.z * 0.01], rotation: [o.quat.x, o.quat.y, o.quat.z, o.quat.w] }); }
  const materials = sc.mats.map(m => { const o = { name: m.name, pbrMetallicRoughness: { baseColorFactor: [m.col[0], m.col[1], m.col[2], 1], metallicFactor: 0, roughnessFactor: m.rough } }; if (m.tex >= 0) o.pbrMetallicRoughness.baseColorTexture = { index: m.tex }; if (m.alpha) o.alphaMode = 'BLEND'; return o; });
  const json = { asset: { version: '2.0', generator: 'Kerf' }, scene: 0, scenes: [{ name: 'Bench', nodes: nodes.map((x, i) => i) }], nodes, meshes, materials, accessors: acc };
  if (sc.texs.length) { json.images = sc.texs.map(t => ({ name: t.name, mimeType: t.mime, bufferView: view(t.bytes) })); json.textures = sc.texs.map((t, i) => ({ name: t.name, sampler: t.alpha ? 1 : 0, source: i })); json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }, { magFilter: 9729, minFilter: 9729, wrapS: 33071, wrapT: 33071 }]; }
  const tail = (4 - off % 4) % 4; if (tail) { chunks.push(new Uint8Array(tail)); off += tail; } json.bufferViews = views; json.buffers = [{ byteLength: off }];
  let js = new TextEncoder().encode(JSON.stringify(json)); if (js.length % 4) { const p = new Uint8Array(js.length + 4 - js.length % 4).fill(32); p.set(js); js = p; }
  const head = new DataView(new ArrayBuffer(20)), bh = new DataView(new ArrayBuffer(8)); head.setUint32(0, 0x46546c67, true); head.setUint32(4, 2, true); head.setUint32(8, 28 + js.length + off, true); head.setUint32(12, js.length, true); head.setUint32(16, 0x4e4f534a, true); bh.setUint32(0, off, true); bh.setUint32(4, 0x004e4942, true);
  return joinBytes([new Uint8Array(head.buffer), js, new Uint8Array(bh.buffer), ...chunks]);
}

/* ---- OBJ: a zip of the model, its materials and its pictures. Metres, everything already in place */
const CRCT = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
const crc32 = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRCT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zipStore(files) {
  const enc = new TextEncoder(), body = [], cen = []; let off = 0;
  for (const f of files) { const nm = enc.encode(f.name), crc = crc32(f.bytes), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, f.bytes.length, true); h.setUint32(22, f.bytes.length, true); h.setUint16(26, nm.length, true);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, f.bytes.length, true); c.setUint32(24, f.bytes.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    body.push(new Uint8Array(h.buffer), nm, f.bytes); cen.push(new Uint8Array(c.buffer), nm); off += 30 + nm.length + f.bytes.length; }
  const cb = joinBytes(cen), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cb.length, true); e.setUint32(16, off, true);
  return joinBytes([...body, cb, new Uint8Array(e.buffer)]);
}
async function makeObj() {
  const sc = benchMeshes(true); await Promise.all(sc.texs.map(encodeTex)); const f = x => String(+x.toFixed(6)), out = ['# Kerf', '# metres, Y up', 'mtllib bench.mtl'], v = V3(0, 0, 0); let base = 1;
  for (const o of sc.objs) { out.push('o ' + o.name); for (const g of o.groups) { const n = g.pos.length / 3;
      for (let i = 0; i < n; i++) { v.set(g.pos[3 * i], g.pos[3 * i + 1], g.pos[3 * i + 2]).applyQuaternion(o.quat).add(o.pos).multiplyScalar(0.01); out.push('v ' + f(v.x) + ' ' + f(v.y) + ' ' + f(v.z)); }
      for (let i = 0; i < n; i++) out.push('vt ' + f(g.uv[2 * i]) + ' ' + f(g.uv[2 * i + 1]));
      for (let i = 0; i < n; i++) { v.set(g.nor[3 * i], g.nor[3 * i + 1], g.nor[3 * i + 2]).applyQuaternion(o.quat); out.push('vn ' + f(v.x) + ' ' + f(v.y) + ' ' + f(v.z)); }
      out.push('usemtl ' + sc.mats[g.mat].name); for (let i = 0; i < g.idx.length; i += 3) { const a = g.idx[i] + base, b = g.idx[i + 1] + base, c = g.idx[i + 2] + base; out.push('f ' + a + '/' + a + '/' + a + ' ' + b + '/' + b + '/' + b + ' ' + c + '/' + c + '/' + c); } base += n; } }
  const mtl = ['# Kerf']; for (const m of sc.mats) { const k = srgb(m.col); mtl.push('', 'newmtl ' + m.name, 'Kd ' + f(k[0]) + ' ' + f(k[1]) + ' ' + f(k[2]), 'Ks 0.04 0.04 0.04', 'Ns ' + Math.round(5 + (1 - m.rough) * 200), 'd 1', 'illum 2'); if (m.tex >= 0) { mtl.push('map_Kd ' + sc.texs[m.tex].file); if (m.alpha) mtl.push('map_d ' + sc.texs[m.tex].file); } }
  const enc = new TextEncoder(); return zipStore([{ name: 'bench.obj', bytes: enc.encode(out.join('\n') + '\n') }, { name: 'bench.mtl', bytes: enc.encode(mtl.join('\n') + '\n') }, ...sc.texs.map(t => ({ name: t.file, bytes: t.bytes }))]);
}

/* ---- FBX 7.4, binary, centimetres. Each part sits at its own centre; its turn is already in its points, so no program has to agree with another about Euler angles */
const FX = { I: v => ({ t: 'I', v }), D: v => ({ t: 'D', v }), L: v => ({ t: 'L', v }), C: v => ({ t: 'C', v }), S: v => ({ t: 'S', v: typeof v === 'string' ? new TextEncoder().encode(v) : v }), R: v => ({ t: 'R', v }), d: v => ({ t: 'd', v }), i: v => ({ t: 'i', v }) };
const fxN = (name, props, kids) => ({ name, props: props || [], kids: kids || [] }), fxName = (n, cls) => { const a = new TextEncoder().encode(n), b = new TextEncoder().encode(cls), o = new Uint8Array(a.length + 2 + b.length); o.set(a); o[a.length] = 0; o[a.length + 1] = 1; o.set(b, a.length + 2); return o; };
function fxProp(p) {
  const T = p.t.charCodeAt(0), v = p.v; let b, d;
  if (p.t === 'I') { b = new Uint8Array(5); new DataView(b.buffer).setInt32(1, v, true); }
  else if (p.t === 'D') { b = new Uint8Array(9); new DataView(b.buffer).setFloat64(1, v, true); }
  else if (p.t === 'L') { b = new Uint8Array(9); d = new DataView(b.buffer); d.setUint32(1, v >>> 0, true); d.setInt32(5, Math.floor(v / 4294967296), true); }
  else if (p.t === 'C') { b = new Uint8Array(2); b[1] = v ? 1 : 0; }
  else if (p.t === 'S' || p.t === 'R') { b = new Uint8Array(5 + v.length); new DataView(b.buffer).setUint32(1, v.length, true); b.set(v, 5); }
  else { const w = p.t === 'd' ? 8 : 4; b = new Uint8Array(13 + w * v.length); d = new DataView(b.buffer); d.setUint32(1, v.length, true); d.setUint32(5, 0, true); d.setUint32(9, w * v.length, true); for (let i = 0; i < v.length; i++) w === 8 ? d.setFloat64(13 + 8 * i, v[i], true) : d.setInt32(13 + 4 * i, v[i], true); }
  b[0] = T; return b;
}
function fxNode(n, start, last) {                            // a record knows where it ends in the file, so it is told where it starts
  const nm = new TextEncoder().encode(n.name), props = n.props.map(fxProp), plen = props.reduce((a, b) => a + b.length, 0), head = new Uint8Array(13 + nm.length), parts = [head, ...props]; let off = start + head.length + plen;
  n.kids.forEach((k, i) => { const b = fxNode(k, off, i === n.kids.length - 1); parts.push(b); off += b.length; });
  if (n.kids.length || (!n.props.length && !last)) { parts.push(new Uint8Array(13)); off += 13; }
  const d = new DataView(head.buffer); d.setUint32(0, off, true); d.setUint32(4, n.props.length, true); d.setUint32(8, plen, true); head[12] = nm.length; head.set(nm, 13); return joinBytes(parts);
}
async function makeFbx() {
  const sc = benchMeshes(true); await Promise.all(sc.texs.map(encodeTex)); const { I, D, L, C, S, R } = FX; let uid = 1000000; const id = () => ++uid, now = new Date(), v = V3(0, 0, 0);
  const P = (...a) => fxN('P', a), Pi = (n, x) => P(S(n), S('int'), S('Integer'), S(''), I(x)), Pd = (n, x) => P(S(n), S('double'), S('Number'), S(''), D(x)), Pc = (n, c) => P(S(n), S('Color'), S(''), S('A'), D(c[0]), D(c[1]), D(c[2])), Pn = (n, x) => P(S(n), S('Number'), S(''), S('A'), D(x)), Pv = (n, c) => P(S(n), S(n), S(''), S('A'), D(c[0]), D(c[1]), D(c[2]));
  const objects = [], cons = [], oo = (a, b) => cons.push(fxN('C', [S('OO'), L(a), L(b)])), op = (a, b, k) => cons.push(fxN('C', [S('OP'), L(a), L(b), S(k)]));
  const texId = sc.texs.map(t => { const ti = id(), vi = id(), tn = fxName(t.name, 'Texture'), vn = fxName(t.name, 'Video');
    objects.push(fxN('Texture', [L(ti), S(tn), S('')], [fxN('Type', [S('TextureVideoClip')]), fxN('Version', [I(202)]), fxN('TextureName', [S(tn)]), fxN('Properties70', [], [P(S('UseMaterial'), S('bool'), S(''), S(''), I(1)), P(S('WrapModeU'), S('enum'), S(''), S(''), I(t.alpha ? 1 : 0)), P(S('WrapModeV'), S('enum'), S(''), S(''), I(t.alpha ? 1 : 0))]),
      fxN('Media', [S(vn)]), fxN('FileName', [S(t.file)]), fxN('RelativeFilename', [S(t.file)]), fxN('ModelUVTranslation', [D(0), D(0)]), fxN('ModelUVScaling', [D(1), D(1)]), fxN('Texture_Alpha_Source', [S(t.alpha ? 'Alpha_Black' : 'None')]), fxN('Cropping', [I(0), I(0), I(0), I(0)])]));
    objects.push(fxN('Video', [L(vi), S(vn), S('Clip')], [fxN('Type', [S('Clip')]), fxN('Properties70', [], [P(S('Path'), S('KString'), S('XRefUrl'), S(''), S(t.file))]), fxN('UseMipMap', [I(0)]), fxN('Filename', [S(t.file)]), fxN('RelativeFilename', [S(t.file)]), fxN('Content', [R(t.bytes)])]));
    oo(vi, ti); return ti; });
  const matId = sc.mats.map(m => { const mi = id(), k = srgb(m.col), sh = (1 - m.rough) * 60 + 4;
    objects.push(fxN('Material', [L(mi), S(fxName(m.name, 'Material')), S('')], [fxN('Version', [I(102)]), fxN('ShadingModel', [S('Phong')]), fxN('MultiLayer', [I(0)]), fxN('Properties70', [], [Pc('DiffuseColor', k), Pn('DiffuseFactor', 1), Pc('AmbientColor', [0, 0, 0]), Pc('SpecularColor', [0.2, 0.2, 0.2]), Pn('SpecularFactor', (1 - m.rough) * 0.5), Pn('Shininess', sh), Pn('ShininessExponent', sh), Pn('Opacity', 1), Pn('TransparencyFactor', 0)])]));
    if (m.tex >= 0) { op(texId[m.tex], mi, 'DiffuseColor'); if (m.alpha) op(texId[m.tex], mi, 'TransparentColor'); } return mi; });
  for (const o of sc.objs) { const gi = id(), mi = id(), slots = o.groups.map(g => g.mat).filter((m, i, a) => a.indexOf(m) === i), verts = [], pvi = [], nor = [], uv = [], uvi = [], mats = []; let base = 0;
    for (const g of o.groups) { const n = g.pos.length / 3, slot = slots.indexOf(g.mat); for (let i = 0; i < n; i++) { v.set(g.pos[3 * i], g.pos[3 * i + 1], g.pos[3 * i + 2]).applyQuaternion(o.quat); verts.push(v.x, v.y, v.z); uv.push(g.uv[2 * i], g.uv[2 * i + 1]); }
      for (let i = 0; i < g.idx.length; i += 3) { const t = [g.idx[i], g.idx[i + 1], g.idx[i + 2]]; pvi.push(t[0] + base, t[1] + base, -(t[2] + base) - 1); mats.push(slot); for (const a of t) { v.set(g.nor[3 * a], g.nor[3 * a + 1], g.nor[3 * a + 2]).applyQuaternion(o.quat); nor.push(v.x, v.y, v.z); uvi.push(a + base); } } base += n; }
    objects.push(fxN('Geometry', [L(gi), S(fxName(o.name, 'Geometry')), S('Mesh')], [fxN('Vertices', [FX.d(verts)]), fxN('PolygonVertexIndex', [FX.i(pvi)]), fxN('GeometryVersion', [I(124)]),
      fxN('LayerElementNormal', [I(0)], [fxN('Version', [I(101)]), fxN('Name', [S('')]), fxN('MappingInformationType', [S('ByPolygonVertex')]), fxN('ReferenceInformationType', [S('Direct')]), fxN('Normals', [FX.d(nor)])]),
      fxN('LayerElementUV', [I(0)], [fxN('Version', [I(101)]), fxN('Name', [S('UVMap')]), fxN('MappingInformationType', [S('ByPolygonVertex')]), fxN('ReferenceInformationType', [S('IndexToDirect')]), fxN('UV', [FX.d(uv)]), fxN('UVIndex', [FX.i(uvi)])]),
      fxN('LayerElementMaterial', [I(0)], [fxN('Version', [I(101)]), fxN('Name', [S('')]), fxN('MappingInformationType', [S(slots.length > 1 ? 'ByPolygon' : 'AllSame')]), fxN('ReferenceInformationType', [S('IndexToDirect')]), fxN('Materials', [FX.i(slots.length > 1 ? mats : [0])])]),
      fxN('Layer', [I(0)], [fxN('Version', [I(100)]), ...['LayerElementNormal', 'LayerElementUV', 'LayerElementMaterial'].map(k => fxN('LayerElement', [], [fxN('Type', [S(k)]), fxN('TypedIndex', [I(0)])]))])]));
    objects.push(fxN('Model', [L(mi), S(fxName(o.name, 'Model')), S('Mesh')], [fxN('Version', [I(232)]), fxN('Properties70', [], [Pv('Lcl Translation', [o.pos.x, o.pos.y, o.pos.z]), Pv('Lcl Rotation', [0, 0, 0]), Pv('Lcl Scaling', [1, 1, 1]), Pi('DefaultAttributeIndex', 0), P(S('InheritType'), S('enum'), S(''), S(''), I(1))]), fxN('MultiLayer', [I(0)]), fxN('MultiTake', [I(0)]), fxN('Shading', [C(true)]), fxN('Culling', [S('CullingOff')])]));
    oo(mi, 0); oo(gi, mi); for (const s of slots) oo(matId[s], mi); }
  const count = (t, n) => fxN('ObjectType', [S(t)], [fxN('Count', [I(n)])]), nT = sc.texs.length, nM = sc.mats.length, nO = sc.objs.length;
  const top = [
    fxN('FBXHeaderExtension', [], [fxN('FBXHeaderVersion', [I(1003)]), fxN('FBXVersion', [I(7400)]), fxN('EncryptionType', [I(0)]),
      fxN('CreationTimeStamp', [], [fxN('Version', [I(1000)]), fxN('Year', [I(now.getFullYear())]), fxN('Month', [I(now.getMonth() + 1)]), fxN('Day', [I(now.getDate())]), fxN('Hour', [I(now.getHours())]), fxN('Minute', [I(now.getMinutes())]), fxN('Second', [I(now.getSeconds())]), fxN('Millisecond', [I(0)])]), fxN('Creator', [S('Kerf')]),
      fxN('SceneInfo', [S(fxName('GlobalInfo', 'SceneInfo')), S('UserData')], [fxN('Type', [S('UserData')]), fxN('Version', [I(100)]), fxN('MetaData', [], [fxN('Version', [I(100)]), fxN('Title', [S('Bench')]), fxN('Subject', [S('')]), fxN('Author', [S('')]), fxN('Keywords', [S('')]), fxN('Revision', [S('')]), fxN('Comment', [S('')])])])]),
    fxN('FileId', [R(new Uint8Array([0x28, 0xb3, 0x2a, 0xeb, 0xb6, 0x24, 0xcc, 0xc2, 0xbf, 0xc8, 0xb0, 0x2a, 0xa9, 0x2b, 0xfc, 0xf1]))]), fxN('CreationTime', [S('1970-01-01 10:00:00:000')]), fxN('Creator', [S('Kerf')]),
    fxN('GlobalSettings', [], [fxN('Version', [I(1000)]), fxN('Properties70', [], [Pi('UpAxis', 1), Pi('UpAxisSign', 1), Pi('FrontAxis', 2), Pi('FrontAxisSign', 1), Pi('CoordAxis', 0), Pi('CoordAxisSign', 1), Pi('OriginalUpAxis', -1), Pi('OriginalUpAxisSign', 1), Pd('UnitScaleFactor', 1), Pd('OriginalUnitScaleFactor', 1),
      P(S('AmbientColor'), S('ColorRGB'), S('Color'), S(''), D(0), D(0), D(0)), P(S('DefaultCamera'), S('KString'), S(''), S(''), S('Producer Perspective')), P(S('TimeMode'), S('enum'), S(''), S(''), I(11)), P(S('TimeSpanStart'), S('KTime'), S('Time'), S(''), L(0)), P(S('TimeSpanStop'), S('KTime'), S('Time'), S(''), L(46186158000)), Pd('CustomFrameRate', 24)])]),
    fxN('Documents', [], [fxN('Count', [I(1)]), fxN('Document', [L(id()), S('Scene'), S('Scene')], [fxN('Properties70', [], [P(S('SourceObject'), S('object'), S(''), S('')), P(S('ActiveAnimStackName'), S('KString'), S(''), S(''), S(''))]), fxN('RootNode', [L(0)])])]),
    fxN('References'),
    fxN('Definitions', [], [fxN('Version', [I(100)]), fxN('Count', [I(1 + 2 * nO + nM + 2 * nT)]), count('GlobalSettings', 1), count('Model', nO), count('Geometry', nO), count('Material', nM), ...(nT ? [count('Texture', nT), count('Video', nT)] : [])]),
    fxN('Objects', [], objects), fxN('Connections', [], cons), fxN('Takes', [], [fxN('Current', [S('')])])];
  const head = new Uint8Array(27); head.set(new TextEncoder().encode('Kaydara FBX Binary  ')); head[20] = 0; head[21] = 0x1a; head[22] = 0; new DataView(head.buffer).setUint32(23, 7400, true);
  const parts = [head]; let off = 27; top.forEach((n, i) => { const b = fxNode(n, off, i === top.length - 1); parts.push(b); off += b.length; }); parts.push(new Uint8Array(13)); off += 13;
  const foot = [0xfa, 0xbc, 0xab, 0x09, 0xd0, 0xc8, 0xd4, 0x66, 0xb1, 0x76, 0xfb, 0x83, 0x1c, 0xf7, 0x26, 0x7e, 0, 0, 0, 0]; off += 20; let pad = ((off + 15) & ~15) - off; if (pad === 0) pad = 16;
  const end = new Uint8Array(pad + 4 + 120 + 16); new DataView(end.buffer).setUint32(pad, 7400, true); end.set([0xf8, 0x5a, 0x8c, 0x6a, 0xde, 0xf5, 0xd9, 0x7e, 0xec, 0xe9, 0x0c, 0xe3, 0x75, 0x8f, 0x29, 0x0b], pad + 124);
  return joinBytes([...parts, new Uint8Array(foot), end]);
}
