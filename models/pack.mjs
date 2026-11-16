// Kerf · tool models: models/tools.glb (what Blender wrote) → public/toolpack.js (what the page loads).
// The pack holds the same meshes with their numbers in 16 and 8 bits instead of 32-bit floats, and the same JPEGs, gzipped and written
// as text inside a script, so that the page can load it from a folder as well as from the Worker. `node models/pack.mjs`, no dependencies.
//
// Layout, before gzip: uint32 length of the header · the header as JSON · the data.
//   header.mats   [{ n: name, c: [r, g, b] linear, m: metallic, r: roughness, col, orm, nor: index into imgs or -1, ns: normal strength,
//                    a: 1 if the colour picture's alpha cuts it out (a maker's mark), mm: 1 if the orm picture's blue says where it is metal (chipped paint) }]
//   header.imgs   [[offset, length, mime]]
//   header.tools  { id: [{ m: material, v: vertices, i: indices, o: offset, lo: least corner in cm, q: size of one step of position in cm,
//                          ulo: least UV, uq: size of one step of UV, bit: 1 if part of the drill's bit }] }
//   a part's data, from its offset, is rows of bytes, every row holding the change from one vertex (or index) to the next, which is what makes it pack small:
//     x, y, z as steps from lo: for each, a row of low bytes then a row of high bytes · the normal's x, y, z as int8, a row each · u, v like the positions ·
//     the shade and wear baked into the vertex, its red, green and blue (0–255), a row each · the indices, as zigzag differences: a row of low bytes, a row of high bytes
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
let g, bin, MOFF = 0;                                              // the GLB being read, and where its materials start in the pack's list
function open(file) { const glb = readFileSync(join(here, file)); if (glb.readUInt32LE(0) !== 0x46546c67) throw new Error(file + ' is not a GLB'); const jl = glb.readUInt32LE(12); g = JSON.parse(glb.subarray(20, 20 + jl).toString('utf8')); bin = glb.subarray(20 + jl + 8); }
open('tools.glb');
const COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] }, WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(i) {
  const a = g.accessors[i], bv = g.bufferViews[a.bufferView], [T, size] = COMP[a.componentType], w = WIDTH[a.type], stride = bv.byteStride || size * w, out = new Float64Array(a.count * w);
  const dv = new DataView(bin.buffer, bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0));
  const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
  const unit = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 1;
  for (let k = 0; k < a.count; k++) for (let c = 0; c < w; c++) out[k * w + c] = dv[get](k * stride + c * size, true) / unit;
  return out;
}

const chunks = []; let at = 0;
const put = buf => { const o = at; chunks.push(buf); at += buf.length; if (at % 2) { chunks.push(Buffer.alloc(1)); at++; } return o; };
const imgs = (g.images || []).map(im => { const bv = g.bufferViews[im.bufferView], b = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength); return [put(Buffer.from(b)), b.length, im.mimeType]; });
const tex = t => t ? g.textures[t.index].source : -1;
const matOf = m => { const p = m.pbrMetallicRoughness || {}, c = p.baseColorFactor || [1, 1, 1, 1];
  return { n: m.name, c: c.slice(0, 3).map(v => +v.toFixed(4)), m: m.extras && m.extras.metal === 0 ? 0 : p.metallicFactor == null ? 1 : +p.metallicFactor.toFixed(3), r: p.roughnessFactor == null ? 1 : +p.roughnessFactor.toFixed(3),
    col: tex(p.baseColorTexture), orm: tex(p.metallicRoughnessTexture), nor: tex(m.normalTexture), ns: m.normalTexture && m.normalTexture.scale != null ? m.normalTexture.scale : 1,
    a: m.alphaMode === 'BLEND' ? 1 : 0, mm: m.extras && m.extras.metal === 2 ? 1 : 0 }; }, mats = g.materials.map(matOf);

/* A bruise is modelled as faces given a darker wood (…_bruise), which shows in the game as patches with the faces' own hard edges.
   Here those faces go back into the wood they were taken from, and the darkening goes into the vertices instead, fading out over a few rings of faces round the place. */
function soften(list) {
  for (const b of list.filter(x => /_bruise/.test(mats[x.m].n))) {
    const place = (x, k) => Math.round(x.P[k * 3] * 1e5) + ' ' + Math.round(x.P[k * 3 + 1] * 1e5) + ' ' + Math.round(x.P[k * 3 + 2] * 1e5), mine = new Set(); for (let k = 0; k < b.P.length / 3; k++) mine.add(place(b, k));
    const same = x => x !== b && !/_bruise/.test(mats[x.m].n) && ['col', 'orm', 'nor'].every(f => mats[x.m][f] === mats[b.m][f]) && /_end$/.test(mats[x.m].n) === /_end$/.test(mats[b.m].n);
    const touch = x => { let n = 0; for (let k = 0; k < x.P.length / 3; k++) if (mine.has(place(x, k))) n++; return n; };      // the wood it was cut from is the one of the same pictures that it lies in
    const a = list.filter(same).map(x => [touch(x), x]).sort((p, q) => q[0] - p[0]).filter(p => p[0] > 0).map(p => p[1])[0]; if (!a) { console.log('a bruise with no wood round it: ' + mats[b.m].n); continue; }
    const va = a.P.length / 3, v = va + b.P.length / 3, cat = (x, y) => { const o = new Float64Array(x.length + y.length); o.set(x); o.set(y, x.length); return o; };
    const shade = x => { const n = x.P.length / 3, o = new Float64Array(n * 3).fill(1); if (x.C) for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) o[k * 3 + c] = x.C[k * x.cw + c]; return o; };
    const P = cat(a.P, b.P), N = cat(a.N, b.N), U = cat(a.U, b.U), C = cat(shade(a), shade(b)), I = cat(a.I, b.I); for (let k = a.I.length; k < I.length; k++) I[k] += va;
    const id = new Int32Array(v), seen = new Map(); let w = 0;                           // vertices in one place are one point of the skin, whichever piece or face they belong to
    for (let k = 0; k < v; k++) { const key = place({ P }, k); let j = seen.get(key); if (j == null) seen.set(key, j = w++); id[k] = j; }
    let amt = new Float64Array(w); const cnt = new Float64Array(w), near = Array.from({ length: w }, () => new Set());
    for (let t = 0; t < I.length; t += 3) { const tri = [id[I[t]], id[I[t + 1]], id[I[t + 2]]]; for (const j of tri) { amt[j] += t >= a.I.length ? 1 : 0; cnt[j]++; for (const k of tri) if (k !== j) near[j].add(k); } }
    for (let j = 0; j < w; j++) amt[j] /= cnt[j] || 1;
    for (let pass = 0; pass < 3; pass++) { const next = amt.slice(); for (let j = 0; j < w; j++) if (near[j].size) { let sum = 0; for (const k of near[j]) sum += amt[k]; next[j] = 0.5 * amt[j] + 0.5 * sum / near[j].size; } amt = next; }
    const ca = mats[a.m].c, cb = mats[b.m].c;
    for (let k = 0; k < v; k++) { const t = Math.min(1, amt[id[k]] * 1.3); for (let c = 0; c < 3; c++) C[k * 3 + c] *= 1 + (cb[c] / ca[c] - 1) * t; }
    Object.assign(a, { P, N, U, I, C, cw: 3 }); list.splice(list.indexOf(b), 1);
  }
  return list;
}

const tools = {}, stats = [];
const roots = new Set(g.scenes[g.scene || 0].nodes);
function parts(node, bit, out) {
  if (node.translation || node.rotation || node.scale || node.matrix) throw new Error(node.name + ' has a transform: the models are meant to be written in place');
  if (node.mesh != null) for (const pr of soften(g.meshes[node.mesh].primitives.map(pr => { const P = read(pr.attributes.POSITION), C = pr.attributes.COLOR_0 != null ? read(pr.attributes.COLOR_0) : null;
      return { m: pr.material + MOFF, P, N: read(pr.attributes.NORMAL), U: pr.attributes.TEXCOORD_0 != null ? read(pr.attributes.TEXCOORD_0) : new Float64Array(P.length / 3 * 2), I: read(pr.indices), C, cw: C ? C.length / (P.length / 3) : 0 }; }))) {
    const { P, N, U, I, C, cw } = pr, v = P.length / 3;
    if (v > 65535) throw new Error(node.name + ': a part with more than 65535 vertices');
    for (let k = 0; k < P.length; k++) P[k] *= 100;                                    // metres → the game's centimetres
    for (let k = 1; k < U.length; k += 2) U[k] = 1 - U[k];                             // glTF counts v downward; three.js, with its default flipY, upward
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], ulo = [1e9, 1e9], uhi = [-1e9, -1e9];
    for (let k = 0; k < v; k++) { for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[k * 3 + c]); hi[c] = Math.max(hi[c], P[k * 3 + c]); } for (let c = 0; c < 2; c++) { ulo[c] = Math.min(ulo[c], U[k * 2 + c]); uhi[c] = Math.max(uhi[c], U[k * 2 + c]); } }
    const q = Math.max(0.008, Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 65000), uq = Math.max(1 / 1024, Math.max(uhi[0] - ulo[0], uhi[1] - ulo[1]) / 65000);   // 0.08 mm, and a thousandth of a map's repeat
    const b = Buffer.alloc(v * 16 + I.length * 2); let o = 0;
    const wide = (n, f) => { let was = 0; for (let k = 0; k < n; k++) { const x = f(k), d = (x - was) & 65535; was = x; b[o + k] = d & 255; b[o + n + k] = d >> 8; } o += 2 * n; };
    const byte = (n, f) => { let was = 0; for (let k = 0; k < n; k++) { const x = f(k); b[o + k] = (x - was) & 255; was = x; } o += n; };
    for (let c = 0; c < 3; c++) wide(v, k => Math.round((P[k * 3 + c] - lo[c]) / q));
    for (let c = 0; c < 3; c++) byte(v, k => Math.max(-127, Math.min(127, Math.round(N[k * 3 + c] * 127))) & 255);
    for (let c = 0; c < 2; c++) wide(v, k => Math.round((U[k * 2 + c] - ulo[c]) / uq));
    for (let c = 0; c < 3; c++) byte(v, k => C ? Math.min(255, Math.round(Math.max(0, Math.min(1, C[k * cw + c])) * 31) * 8 + 7) : 255);      // 32 steps are plenty for shade, and pack far smaller than 256
    { let was = 0; const n = I.length; for (let k = 0; k < n; k++) { const d = I[k] - was, z = d < 0 ? -d * 2 - 1 : d * 2; was = I[k]; b[o + k] = z & 255; b[o + n + k] = z >> 8; } o += 2 * n; }
    const r3 = a => a.map(x => +x.toFixed(4));
    out.push({ m: pr.m, v, i: I.length, o: put(b), lo: r3(lo), q: +q.toFixed(6), ulo: r3(ulo), uq: +uq.toFixed(7), bit: bit ? 1 : 0 });
  }
  for (const c of node.children || []) parts(g.nodes[c], bit || /__bit$/.test(g.nodes[c].name), out);
  return out;
}
for (const i of roots) { const n = g.nodes[i]; tools[n.name] = parts(n, false, []); stats.push([n.name, tools[n.name].reduce((s, p) => s + p.i / 3, 0)]); }
/* The hands that hold the tools (models/hands.py, built into hands.glb) go into the same pack, their materials after the tools'. They have no pictures. */
if (existsSync(join(here, 'hands.glb'))) { open('hands.glb'); if ((g.images || []).length) throw new Error('hands.glb has pictures: the pack does not take them from a second GLB');
  MOFF = mats.length; mats.push(...g.materials.map(matOf)); for (const i of g.scenes[g.scene || 0].nodes) { const n = g.nodes[i]; tools[n.name] = parts(n, false, []); stats.push([n.name, tools[n.name].reduce((s, p) => s + p.i / 3, 0)]); } }

const head = Buffer.from(JSON.stringify({ mats, imgs, tools })), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
const raw = Buffer.concat([len, head, ...chunks]), gz = gzipSync(raw, { level: 9 });
writeFileSync(join(here, '..', 'public', 'toolpack.js'), '/* Kerf: the tools\' models. Written by models/pack.mjs from models/tools.glb; do not edit. */\n__toolPack("' + gz.toString('base64') + '");\n');
const imgBytes = imgs.reduce((s, i) => s + i[1], 0), tris = stats.reduce((s, t) => s + t[1], 0);
console.log(stats.length + ' tools · ' + tris + ' triangles · ' + mats.length + ' materials · ' + imgs.length + ' pictures (' + Math.round(imgBytes / 1024) + ' KB)');
console.log('pack ' + Math.round(raw.length / 1024) + ' KB · gzipped ' + Math.round(gz.length / 1024) + ' KB · public/toolpack.js ' + Math.round(gz.length * 4 / 3 / 1024) + ' KB');
