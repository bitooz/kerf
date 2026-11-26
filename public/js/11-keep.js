// Kerf · Saving a bench: on the device, online, in a file, behind a link.
'use strict';
/* ---------- keeping a bench: on this device, in a file, behind a link. And taking it out as a 3D model */
const IO = { sig: '', prev: null, busy: false, dbp: null, max: 2 * 1024 * 1024, api: '/api/share', ls: 0, lt: 0,
  cloud: '/api/bench', cmax: 6 * 1024 * 1024, cgap: 45000, cneed: false, csig: '', cbusy: false, ct: 0, cs: 0, cfail: 0, coff: !/^https?:$/.test(window.location.protocol) };   // ls, cs: when the device and the shop last took the bench (-1: the device would not)
const r3 = v => Math.round(v * 1000) / 1000, r5 = v => Math.round(v * 1e5) / 1e5, PNG = 'data:image/png;base64,';
const num = (v, lo, hi, d) => typeof v === 'number' && isFinite(v) ? clamp(v, lo, hi) : d;
function blankCv(cv) { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 6) return false; return true; }
function layerPng(L, cut) {                                  // a face's paint (or its carving) as a picture, kept until the face changes again
  const cv = cut ? L.cut : L.cv; if (!cv) return null; const k = cut ? 'pngC' : 'pngP', v = L.tex.version; if (L[k] && L[k].v === v) return L[k].d;
  const d = blankCv(cv) ? null : cv.toDataURL('image/png'); L[k] = { v, d }; return d;
}
const ml = k => (k.along ? 1 : 0) | (k.along && k.a === 1 ? 2 : 0) | (k.oc ? 4 : 0);      // a line's kind, packed: along the part, at a height (y) rather than across (z), drawn on sawn wood
function partState(p) { const m = p.mesh, o = { s: p.st.kind === 'box' ? [r3(p.st.w), r3(p.st.t)] : [r3(p.st.r)], w: p.sp, L: r3(p.L), p: m.position.toArray().map(r5), q: m.quaternion.toArray().map(r5), g: p.grp };
    if (r3(p.off)) o.o = r3(p.off);      /* an offset that rounds to nothing is not written, so the part reads back as it was */
    if (p.skL || p.skR) o.k = [r5(p.skL), r5(p.skR)]; if (p.er.some(r => r > 0)) o.e = p.er.map(r3); if (p.rough !== 0.6) o.r = r3(p.rough); if (p.fin !== 'bare') o.f = p.fin; if (p.float) o.fl = 1;
    if (p.holes.length) o.h = p.holes.map(h => [h.ax, h.sg, r3(h.p[0]), r3(h.p[1]), r3(h.p[2]), r3(h.d), r3(h.depth), h.through ? 1 : 0]);
    if (p.marks.length) o.m = p.marks.map(k => k.kind || k.xo || k.s || k.t ? [r3(k.x), r3(k.z), ml(k), r3(k.w), k.from, k.kind, (k.f === 0 ? 3 : k.f) * k.fs, r3(k.lz), k.ld, k.xo ? 1 : 0].concat(k.s || k.t ? (k.s ? [r3(k.s[0]), r3(k.s[1])] : [-200, 200]) : []).concat(k.t ? [r5(k.t)] : []) : k.from ? [r3(k.x), r3(k.z), ml(k), r3(k.w), k.from] : [r3(k.x), r3(k.z), ml(k), r3(k.w)]);
    if (p.cuts.length) o.c = p.cuts.map(k => { if (k.K) { const c = { K: k.K.map(q => q.map(r5)) }; if (k.sh) c.sh = k.sh; if (k.lo) { c.lo = k.lo.map(r3); c.hi = k.hi.map(r3); } return c; } const c = { x: k.ax, r: [r5(k.a0), r5(k.a1)], p: [].concat(...k.pts).map(r5) }; if (k.keep) c.k = 1; if (k.arcs && k.arcs.length) c.s = k.arcs.map(a => [a[0], a[1], r5(a[2]), r5(a[3])]); return c; });
    if (p.nails.length) o.n = p.nails.map(n => [r3(n.p[0]), r3(n.p[1]), r3(n.p[2]), r5(n.n[0]), r5(n.n[1]), r5(n.n[2]), r3(n.len), n.t]);
    if (p.uo[0] || p.uo[1]) o.u = p.uo.map(r3);
    const a = {}; for (const key in p.art) { const L = p.art[key], d = layerPng(L, false); if (!d) continue; a[key] = { d, ro: r3(L.mesh.material.roughness) }; const c = layerPng(L, true); if (c) a[key].c = c; } if (Object.keys(a).length) o.a = a;
    return o; }
function benchState() {                                      // k: which rules of solid wood the bench was last kept under. gl: which parts are glued to which, by their place in the list
  const st = { v: 1, k: 2, plan: SB.plan ? SB.plan.id : null, sp: SB.sp, parts: SB.pieces.map(partState) }, at = new Map(SB.pieces.map((p, i) => [p.id, i])), gl = [];
  for (const key of SB.glued) { const ids = key.split('|'), a = at.get(+ids[0]), b = at.get(+ids[1]); if (a != null && b != null) gl.push(a < b ? [a, b] : [b, a]); } if (gl.length) st.gl = gl.sort((x, y) => x[0] - y[0] || x[1] - y[1]); return st;
}
function cutsBack(list) {                                    // cuts read from a file: every number is checked, and anything that is not a cut is left out
  const out = [], ok = v => typeof v === 'number' && isFinite(v) && Math.abs(v) < 1e5;
  for (const k of (Array.isArray(list) ? list : []).slice(0, 600)) { try {
    if (k.K) { const K = k.K.slice(0, 12).filter(q => Array.isArray(q) && (q.length === 4 || q.length === 7) && q.every(ok) && Math.hypot(q[0], q[1], q[2]) > 0.5 && (q.length === 4 || q[4] === 0 || q[4] === 1 || q[4] === 2)); if (!K.length) continue; const c = { K }; if (typeof k.sh === 'number' && k.sh >= 0.3 && k.sh <= 1) c.sh = k.sh; if (Array.isArray(k.lo) && Array.isArray(k.hi) && k.lo.length === 3 && k.hi.length === 3 && k.lo.every(ok) && k.hi.every(ok)) { c.lo = k.lo.slice(); c.hi = k.hi.slice(); } out.push(c); continue; }
    if (k.x !== 0 && k.x !== 1 && k.x !== 2) continue; const f = k.p, pts = []; if (!Array.isArray(f) || f.length < 6 || f.length > 400 || !f.every(ok) || !Array.isArray(k.r) || !ok(k.r[0]) || !ok(k.r[1]) || k.r[1] <= k.r[0]) continue;
    for (let i = 0; i + 1 < f.length; i += 2) pts.push([f[i], f[i + 1]]); if (!simple(pts)) continue; const c = { ax: k.x, a0: k.r[0], a1: k.r[1], pts: ccw(pts) }; if (k.k) c.keep = 1;
    if (Array.isArray(k.s) && c.pts === pts) c.arcs = k.s.slice(0, 40).filter(a => Array.isArray(a) && a.length === 4 && a.every(ok)).map(a => [a[0] | 0, a[1] | 0, a[2], a[3]]); out.push(c);
  } catch (e) {} }
  return out;
}
function benchSig() {                                        // cheap to make, and different whenever the bench is
  let s = ''; for (const p of SB.pieces) { const m = p.mesh.position, q = p.mesh.quaternion; s += '|' + p.id + ',' + p.grp + ',' + r3(m.x) + ',' + r3(m.y) + ',' + r3(m.z) + ',' + r5(q.x) + ',' + r5(q.y) + ',' + r5(q.z) + ',' + p.fin + ',' + r3(p.rough) + ',' + p.marks.length + ',' + p.er.join('/') + ',' + p.cuts.length + ',' + p.nails.length;
    for (const h of p.holes) s += ',' + r3(h.depth); for (const k in p.art) s += ',' + k + p.art[k].tex.version; } return s;
}
function paintBack(p, key, a) {
  const w = key === 'w', ax = w ? 1 : +key[0], sg = key[1] === '-' ? -1 : 1; if (!w && !(ax === 0 || ax === 1 || ax === 2)) return null; if (!a || typeof a.d !== 'string' || a.d.slice(0, PNG.length) !== PNG) return null;
  const L = artLayer(p, ax, sg); if (!L || L.key !== key) return null; L.mesh.material.roughness = num(a.ro, 0.05, 1, L.mesh.material.roughness);
  const put = (src, ctx) => new Promise(res => { const im = new Image(); im.onload = () => { ctx.drawImage(im, 0, 0, L.cv.width, L.cv.height); L.tex.needsUpdate = true; res(); }; im.onerror = () => res(); im.src = src; });
  return Promise.all([put(a.d, L.ctx), typeof a.c === 'string' && a.c.slice(0, PNG.length) === PNG ? put(a.c, cutOf(L)) : null]);
}
async function loadBench(st) {                               // what is read here may have come from anybody, so every number is checked
  if (!st || st.v !== 1 || !Array.isArray(st.parts)) throw new Error('not a bench');
  openWorkshop(PLANS.some(p => p.id === st.plan) ? st.plan : null); while (SB.pieces.length) removePiece(SB.pieces[0]); SB.meas = null; SB.sel = null; if (SPECIES[st.sp]) SB.sp = st.sp;
  await partsBack(st, null); sbRefresh(); setTool('hand'); fitAll(); IO.sig = benchSig();
}
async function setBench(st, cur) {                           // the bench set out as st says, with the view and the tool in hand left alone (undo). cur: the bench as it is now, written the same way, part for part
  if (!st || st.v !== 1 || !Array.isArray(st.parts)) throw new Error('not a bench');
  const key = o => { const g = o.g; delete o.g; const t = JSON.stringify(o); o.g = g; return t; }, have = new Map();          // a part that reads the same in both, whatever piece it belongs to, is left as it is
  if (cur && Array.isArray(cur.parts) && cur.parts.length === SB.pieces.length) cur.parts.forEach((o, i) => { const k = key(o); if (!have.has(k)) have.set(k, []); have.get(k).push(SB.pieces[i]); }); else while (SB.pieces.length) removePiece(SB.pieces[0]);
  SB.meas = null; SB.hold = 0; if (SPECIES[st.sp]) SB.sp = st.sp; await partsBack(st, have, key); if (SB.sel && SB.sel.gone) SB.sel = null; sbRefresh();
}
async function partsBack(st, have, key) {                    // the parts of a bench made, or (have) found among those already on it
  const grp = new Map(), jobs = [], made = [], list = st.parts.slice(0, 600), kept = new Set();
  const again = list.map(o => { const l = have ? have.get(key(o)) : null, p = l && l.length ? l.pop() : null; if (p) kept.add(p); return p; }); if (have) for (const p of SB.pieces.slice()) if (!kept.has(p)) removePiece(p);
  list.forEach((o, i) => { let p = again[i]; try { if (!p) p = partFrom(o, jobs); } catch (e) { p = null; } made.push(p || null); if (!p) return; const g = String(o.g); if (!grp.has(g)) grp.set(g, p.id); p.grp = grp.get(g); });
  await Promise.all(jobs);                                  // the paint is back on every face before any part is made again
  SB.pieces.length = 0; for (const p of made) if (p) SB.pieces.push(p);                                       // in the order they were written down in
  SB.glued.clear(); GLUE.at.clear(); for (const g of (Array.isArray(st.gl) ? st.gl : []).slice(0, 4000)) { const a = Array.isArray(g) ? made[g[0]] : null, b = a ? made[g[1]] : null; if (a && b && a !== b) SB.glued.add(glueKey(a, b)); } GLUE.dirty = true;
  if (st.k !== 2) { truePegs(); for (const p of SB.pieces.slice()) if (p.cells && p.cells.length > 1 && p.holes.length) tighten(p); }   /* a bench from before holes were solid: its pegs are put true, and a part that holes have cut in two becomes two parts */
  { const seen = new Set(); for (const p of SB.pieces) if (!seen.has(p.grp)) { seen.add(p.grp); unstick(groupOf(p)); } }   /* touching parts, set a hair inside each other by the rounding of what was written down */
}
function partFrom(o, jobs) {                                 // one part, from what was written down about it
    const s = o.s || [], stock = s.length === 2 ? mkStock(num(s[0], 0.02, 60, 10), num(s[1], 0.02, 60, 1.8)) : STOCK.find(k => k.kind === 'round' && Math.abs(k.r - s[0]) < 0.01); if (!stock || !SPECIES[o.w]) return null;
    const p = newPiece({ st: stock, sp: o.w, L: num(o.L, 0.02, 400, 10), off: num(o.o, -1e4, 1e4, 0), skL: o.k ? num(o.k[0], -1, 1, 0) : 0, skR: o.k ? num(o.k[1], -1, 1, 0) : 0, er: Array.isArray(o.e) && o.e.length === 4 ? o.e.map(v => num(v, 0, 60, 0)) : null, rough: num(o.r, 0, 1, 0.6), fin: FINS[o.f] ? o.f : 'bare',
      cuts: cutsBack(o.c), uo: Array.isArray(o.u) ? [num(o.u[0], -1e4, 1e4, 0), num(o.u[1], -1e4, 1e4, 0)] : null });
    const P = o.p || [], Q = o.q || [], q = p.mesh.quaternion; p.mesh.position.set(num(P[0], -400, 400, 0), num(P[1], -50, 400, 20), num(P[2], -400, 400, 0)); q.set(num(Q[0], -1, 1, 0), num(Q[1], -1, 1, 0), num(Q[2], -1, 1, 0), num(Q[3], -1, 1, 1)); if (q.lengthSq() < 1e-6) q.set(0, 0, 0, 1); q.normalize(); p.float = !!o.fl; touch(p);
    const half = [p.hx, p.hy, p.hz];
    for (const h of (o.h || []).slice(0, 200)) { const ax = h[0]; if (ax !== 0 && ax !== 1 && ax !== 2) continue; addHole(p, { ax, sg: h[1] < 0 ? -1 : 1, p: [num(h[2], -half[0], half[0], 0), num(h[3], -half[1], half[1], 0), num(h[4], -half[2], half[2], 0)], d: num(h[5], 0.1, 10, 1), depth: num(h[6], 0, 2 * half[ax], 0), through: !!h[7] }); }
    for (const k of (o.m || []).slice(0, 200)) addMark(p, { x: num(k[0], -p.hx, p.hx, 0), z: p.st.kind !== 'box' && k[2] & 1 ? num(k[1], -Math.PI, Math.PI, 0) : k[2] & 2 ? num(k[1], -p.hy, p.hy, 0) : num(k[1], -p.hz, p.hz, 0), along: !!(k[2] & 1), a: k[2] & 2 ? 1 : 2, oc: !!(k[2] & 4),      /* along a dowel, z is the angle round it; a line at a height along a board, a y */ w: num(k[3], 0.02, 1, 0.07), from: k[4], kind: k[5] === 1 ? 1 : 0, f: Math.abs(k[6]) === 2 ? 2 : Math.abs(k[6]) === 3 ? 0 : 1, fs: k[6] < 0 ? -1 : 1, lz: num(k[7], -200, 200, 0), ld: k[8], xo: k[9] === 1, s: k.length >= 12 ? [num(k[10], -200, 200, 0), num(k[11], -200, 200, 0)] : null, t: k.length >= 13 ? num(k[12], -0.8, 0.8, 0) : 0 });      /* t: a line drawn at an angle */
    for (const n of (Array.isArray(o.n) ? o.n : []).slice(0, 400)) { const d = [num(n[3], -1, 1, 0), num(n[4], -1, 1, 1), num(n[5], -1, 1, 0)], l = Math.hypot(d[0], d[1], d[2]); if (l < 0.5) continue; const len = num(n[6], 0.5, 15, 3); addNail(p, { p: [num(n[0], -half[0] - 1, half[0] + 1, 0), num(n[1], -half[1], half[1], 0), num(n[2], -half[2], half[2], 0)], n: d.map(v => v / l), len, t: n[7] === 1 || n[7] === 2 ? n[7] : 0, sunk: len }); }
    if (p.holes.some(realHole)) regeo(p);
    for (const key in o.a || {}) jobs.push(paintBack(p, key, o.a[key]));
    return p;
}
async function pack(obj) { const raw = new TextEncoder().encode(JSON.stringify(obj)); if (!window.CompressionStream) return raw; return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); }
async function unpack(buf) { let b = new Uint8Array(buf); if (b[0] === 0x1f && b[1] === 0x8b) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); return JSON.parse(new TextDecoder().decode(b)); }
function sharePicture() {                                    // the bench as it is being looked at, 1200 by 630, for the card that shows where a link is posted. Nothing but the room and the work is in it
  return new Promise(res => { try {
    const hide = [selBox, measLine, outLine, doneLine, ghostLine, kerfPrev, ringPrev, ...TAPE.dots, TAPE.hook, TAPE.blade, MARKS.sq, ...MARKS.dots, AIM.g].filter(Boolean).concat(Object.values(tools)).filter(o => o.visible); for (const o of hide) o.visible = false; selGlow([]); renderer.render(scene, camera); for (const o of hide) o.visible = true;
    const src = renderer.domElement, c = document.createElement('canvas'); c.width = 1200; c.height = 630; const k = Math.max(1200 / src.width, 630 / src.height), w = 1200 / k, h = 630 / k;
    c.getContext('2d').drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, 1200, 630); c.toBlob(b => res(b && b.size <= 400 * 1024 ? b : null), 'image/jpeg', 0.84);
  } catch (e) { res(null); } });
}
function benchThumb() {
  try { renderer.render(scene, camera); const src = renderer.domElement, c = document.createElement('canvas'); c.width = 320; c.height = 200; const k = Math.max(320 / src.width, 200 / src.height), w = 320 / k, h = 200 / k;
    c.getContext('2d').drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, 320, 200); return c.toDataURL('image/jpeg', 0.78); } catch (e) { return ''; }
}

/* ---- on this device: the browser's own database, one record per bench. 'auto' is the bench as it was last left */
function idb() { return IO.dbp || (IO.dbp = new Promise((res, rej) => { try { const q = indexedDB.open('measure-twice', 1);   /* the game's first name. It stays, or every bench kept under it would be lost */ q.onupgradeneeded = () => q.result.createObjectStore('benches', { keyPath: 'id' }); q.onsuccess = () => { const db = q.result; db.onclose = db.onversionchange = () => { try { db.close(); } catch (e) {} IO.dbp = null; }; res(db); }; q.onerror = () => rej(q.error); } catch (e) { rej(e); } })); }   // a browser may throw its database away under us: the next save opens a new one
const dbx = (mode, f) => idb().then(db => new Promise((res, rej) => { const t = db.transaction('benches', mode), q = f(t.objectStore('benches')); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error); }));
const dbPut = rec => dbx('readwrite', s => s.put(rec)), dbGet = id => dbx('readonly', s => s.get(id)), dbDel = id => dbx('readwrite', s => s.delete(id)), dbAll = () => dbx('readonly', s => s.getAll());
const keep = (id, name, extra) => dbPut(Object.assign({ id, name, time: Date.now(), n: SB.pieces.length, thumb: benchThumb(), state: benchState() }, extra));
async function aside(name) { const old = await dbGet('auto'); if (!old || !old.n) return; await dbDel('auto'); old.id = 'k' + old.time; old.name = name; old.kept = 1; await dbPut(old); const ks = (await dbAll()).filter(r => r.kept).sort((a, b) => b.time - a.time); for (const r of ks.slice(5)) await dbDel(r.id); }
async function autoSave() {                                  // runs by itself. The bench someone left last time is set aside, not written over, the first time a new one changes
  if (!SB.on || IO.busy || SB.cut || SB.drag || SB.stroke || SB.drill || S.down || handBusy()) return; const sig = benchSig(); if (sig === IO.sig) return;
  IO.cneed = true; if (IO.ls === -1 && Date.now() - IO.lt < 15000) return;   // a device that refused is asked again, but not every turn
  IO.busy = true; IO.lt = Date.now(); try {
    if (IO.prev) { await aside('Earlier bench'); IO.prev = null; }
    if (SB.pieces.length) { await keep('auto', 'Last bench'); flag(true); IO.ls = Date.now(); mark('mt-ahead', 0); if (sig === IO.csig && IO.cs > 0) mark('mt-ct', IO.ls); } else { await aside('Cleared bench'); flag(false); IO.ls = 0; } IO.sig = sig;   // a cleared bench is set aside too, in case the clearing was a mistake
  } catch (e) { IO.ls = -1; IO.dbp = null; } IO.busy = false; show();
}
/* ---- a second copy, off the device. The shop keeps the last bench of each browser under a key that only that browser has, and gives it back when the device has lost its own */
const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, mark = (k, v) => { try { v ? localStorage.setItem(k, String(v)) : localStorage.removeItem(k); } catch (e) {} };
const ckey = make => { try { let k = localStorage.getItem('mt-key'); if (!/^[a-z0-9]{32,64}$/.test(k || '')) { if (!make) return null; k = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(36).padStart(2, '0')).join(''); localStorage.setItem('mt-key', k); if (localStorage.getItem('mt-key') !== k) return null; } return k; } catch (e) { return null; } };
async function cloudSave(now) {                              // follows autoSave: only what was changed here goes up, and no more often than every cgap
  if (!IO.cneed || IO.coff || IO.cbusy || !SB.on || SB.cut || SB.drag || SB.stroke || SB.drill || S.down) return; const sig = benchSig(), none = !SB.pieces.length; if (sig === IO.csig) { IO.cneed = false; return; }
  if (!now && !none && Date.now() - IO.ct < (IO.ls === -1 ? Math.min(IO.cgap, 10000) : IO.cgap)) return; const k = ckey(!none);   /* sooner when the shop's copy is the only one */ if (!k) { if (none) IO.csig = sig; else IO.coff = true; return; }
  IO.cbusy = true; IO.ct = Date.now(); let r = null, heavy = false;
  try {
    if (none) { mark('mt-ct', 0); mark('mt-ahead', 0); r = await fetch(IO.cloud, { method: 'DELETE', headers: { 'x-bench-key': k } }); }   // a cleared bench is not given back
    else { const b = await pack(benchState()); if (b.length > IO.cmax) heavy = true; else r = await fetch(IO.cloud, { method: 'PUT', body: b, headers: { 'content-type': 'application/octet-stream', 'x-bench-key': k } }); }
  } catch (e) { r = null; }
  if (heavy) { IO.csig = sig; IO.cs = 0; }                   // more paint than the shop takes: the device's own copy is the only one
  else if (r && r.ok) { IO.csig = sig; IO.cfail = 0; IO.cs = none ? 0 : Date.now(); if (!none) { mark('mt-ct', IO.cs); if (IO.ls === -1) mark('mt-ahead', 1); } }
  else if (r && r.status === 429) IO.cfail = 0;              // the shop is busy: a later turn tries again
  else if (r && [404, 405, 501, 503].includes(r.status) || ++IO.cfail >= 3) IO.coff = true;   // no shop behind this copy of the game, or no way to it
  IO.cbusy = false; show();
}
function cloudDrop() { const k = ckey(false); mark('mt-ct', 0); mark('mt-ahead', 0); IO.cs = 0; IO.cneed = false; IO.csig = benchSig(); if (k && !IO.coff) fetch(IO.cloud, { method: 'DELETE', headers: { 'x-bench-key': k } }).catch(() => {}); show(); }
function show() { const l = IO.ls, c = IO.cs; stat(l > 0 ? 'Autosaved ' + clock(l) + (c > 0 ? ' \u00b7 online ' + clock(c) : '') : l === -1 ? (c > 0 ? 'Saved online ' + clock(c) + '. This browser will not store it' : 'Not saved: this browser will not store it') : ''); }
setInterval(() => { autoSave(); cloudSave(); }, 2500); window.addEventListener('pagehide', () => { autoSave(); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') cloudSave(true); });
const flag = on => { try { on ? localStorage.setItem('mt-bench', '1') : localStorage.removeItem('mt-bench'); } catch (e) {} }, opened = () => document.documentElement.classList.remove('opening');
const clock = t => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }), stat = t => { $('svstat').textContent = t; };
const when = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), nParts = n => n + (n === 1 ? ' part' : ' parts');
async function openRecord(id) { try { const r = await dbGet(id); if (!r) return; if (id === 'auto') { IO.prev = null; IO.ls = r.time; stat('Autosaved ' + when(r.time)); } await loadBench(r.state); $('save').hidden = true; $('gallery').hidden = true; canvas.focus(); } catch (e) { say('That bench could not be opened.'); } }
function say(t) { $('svsay').textContent = t; }
async function fillSaves() {
  const box = $('savelist'); let all = []; try { all = (await dbAll()).filter(r => r.n).sort((a, b) => (b.id === 'auto') - (a.id === 'auto') || b.time - a.time); } catch (e) { box.textContent = ''; box.appendChild(mk('p', 'fine', 'This browser will not keep benches on the device. A project file still works.')); return; }
  box.textContent = ''; if (!all.length) { box.appendChild(mk('p', 'fine', 'Nothing kept on this device yet.')); return; } const grid = mk('div', 'tight');
  for (const r of all) { const c = mk('div', 'planc keepc'); if (r.thumb) { const i = new Image(); i.src = r.thumb; i.alt = ''; c.appendChild(i); } else c.appendChild(mk('div', 'ph', ''));
    c.append(mk('b', '', r.id === 'auto' ? 'The bench as you left it' : r.name), mk('span', '', nParts(r.n) + ' · ' + when(r.time)));
    const row = mk('div', 'line'), o = mk('button', 'mini wide', 'Open'), d = mk('button', 'mini wide', 'Delete'); o.type = d.type = 'button'; o.addEventListener('click', () => openRecord(r.id));
    d.addEventListener('click', async () => { if (d.textContent === 'Delete') { d.textContent = 'Sure?'; setTimeout(() => { d.textContent = 'Delete'; }, 2500); return; } try { await dbDel(r.id); if (r.id === 'auto') { IO.prev = null; IO.sig = benchSig(); flag(false); IO.ls = 0; cloudDrop(); } } catch (e) {} fillSaves(); });
    row.append(o, d); c.appendChild(row); grid.appendChild(c); }
  box.appendChild(grid);
}
function openSave() { if (SB.cut) return; say(''); $('svurl').hidden = $('svcopy').hidden = true; $('savex').textContent = SB.on ? 'Back to the bench' : 'Back'; $('save').hidden = false; fillSaves(); }
async function fillResume() {
  const box = $('resume'); box.textContent = ''; box.hidden = true; let all = []; try { all = (await dbAll()).filter(r => r.n); } catch (e) { return; } if (!all.length) return; const auto = all.find(r => r.id === 'auto');
  if (auto && !SB.pieces.length) { const b = mk('button', 'btn main', 'Carry on with your last bench · ' + nParts(auto.n) + ' · ' + when(auto.time)); b.type = 'button'; b.addEventListener('click', () => openRecord('auto')); box.appendChild(b); }
  const s = mk('button', 'btn', 'Benches kept on this device (' + all.length + ')'); s.type = 'button'; s.addEventListener('click', openSave); box.appendChild(s); box.hidden = false;
}
function download(name, bytes, mime) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([bytes], { type: mime })); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
const fileStem = () => ((SB.plan ? SB.plan.name : 'bench').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bench'), mb = n => (n / 1048576).toFixed(1) + ' MB';
const need = () => { if (SB.pieces.length) return true; say('The bench is empty. There is nothing to take yet.'); return false; };
async function job(label, f) { if (IO.job) return; IO.job = true; say(label); try { await f(); } catch (e) { say('That did not work: ' + (e && e.message ? e.message : 'unknown error') + '.'); } IO.job = false; }

$('bSave').addEventListener('click', () => { $('bSave').blur(); openSave(); });
$('savex').addEventListener('click', () => { $('save').hidden = true; if (SB.on) canvas.focus(); });
$('svkeep').addEventListener('click', () => need() && job('Saving…', async () => { const name = $('svname').value.trim() || (SB.plan ? SB.plan.name : 'Free build'); await keep('s' + Date.now(), name); $('svname').value = ''; say('Kept on this device as “' + name + '”.'); fillSaves(); }));
$('svfile').addEventListener('click', () => need() && job('Writing the file…', async () => { const b = await pack(benchState()); download(fileStem() + '.bench', b, 'application/octet-stream'); say('Saved ' + fileStem() + '.bench (' + mb(b.length) + '). Open it here again with “Open a file”.'); }));
$('svopen').addEventListener('click', () => $('svpick').click());
$('svpick').addEventListener('change', () => { const f = $('svpick').files[0]; $('svpick').value = ''; if (f) job('Opening…', async () => { if (f.size > 30 * 1048576) throw new Error('the file is too large'); let st; try { st = await unpack(await f.arrayBuffer()); } catch (e) { throw new Error('this is not a bench file'); } await loadBench(st); $('save').hidden = true; $('gallery').hidden = true; canvas.focus(); }); });
$('svlink').addEventListener('click', () => need() && job('Making the link…', async () => {
  const b = await pack(benchState()); if (b.length > IO.max) throw new Error('this bench is ' + mb(b.length) + ', and a link carries up to ' + mb(IO.max) + '. It is the paint that weighs. A project file has no limit');
  const form = new FormData(), pic = await sharePicture(); form.append('bench', new Blob([b]), 'bench'); if (pic) form.append('image', pic, 'bench.jpg'); form.append('name', $('svname').value.trim()); form.append('n', String(SB.pieces.length));
  let r; try { r = await fetch(IO.api, { method: 'POST', body: form }); } catch (e) { r = null; }
  if (!r || !r.ok) { let why = ''; try { why = (await r.json()).error || ''; } catch (e) {} throw new Error(why || 'links are made on the game’s own site, and this copy cannot reach it. A project file works anywhere'); }
  const id = (await r.json()).id, u = $('svurl'); u.value = window.location.origin + '/s/' + id; u.hidden = $('svcopy').hidden = false; u.focus(); u.select(); say('Anyone with this link gets their own copy of the bench as it is now. Your bench is not changed by what they do. Where the link is posted it shows a picture: the bench as you were looking at it just now' + ($('svname').value.trim() ? ', under the name in the box above.' : '. Type a name in the box above first, and the link carries it.'));
}));
$('svcopy').addEventListener('click', async () => { const u = $('svurl'); try { await navigator.clipboard.writeText(u.value); say('Copied.'); } catch (e) { u.focus(); u.select(); try { document.execCommand('copy'); say('Copied.'); } catch (e2) { say('Select the link and copy it.'); } } });
$('exglb').addEventListener('click', () => need() && job('Building the GLB…', async () => { const b = await makeGlb(); download(fileStem() + '.glb', b, 'model/gltf-binary'); say('Saved ' + fileStem() + '.glb (' + mb(b.length) + '). One file, in metres. Opens in Blender, Windows 3D Viewer, Unity, Godot and on the web.'); }));
$('exobj').addEventListener('click', () => need() && job('Building the OBJ…', async () => { const b = await makeObj(); download(fileStem() + '-obj.zip', b, 'application/zip'); say('Saved ' + fileStem() + '-obj.zip (' + mb(b.length) + '): the OBJ, its MTL and the pictures, in metres. Unzip it and keep the files together.'); }));
$('exfbx').addEventListener('click', () => need() && job('Building the FBX…', async () => { const b = await makeFbx(); download(fileStem() + '.fbx', b, 'application/octet-stream'); say('Saved ' + fileStem() + '.fbx (' + mb(b.length) + '). One file with its pictures inside, in centimetres.'); }));
(async () => {                                               // a link that carries a bench, or the bench left here last time
  let last = null; try { last = await dbGet('auto'); IO.prev = last && last.n ? { n: last.n, time: last.time } : null; } catch (e) {} flag(!!IO.prev);
  const m = /^#s=([a-z0-9]{6,16})$/.exec(window.location.hash) || (!window.location.hash && /^\/s\/([a-z0-9]{6,16})$/.exec(window.location.pathname)), ct = Number(read('mt-ct')) || 0, k = ckey(false);
  if (!m) { if (window.location.hash !== '#lesson') { let got = false;   // coming back: straight to the bench
      if (k && ct && (!IO.prev || read('mt-ahead') === '1')) try {   // the device has lost its copy, or would not take the last one: the copy in the shop is the newer
        const r = await fetch(IO.cloud, { headers: { 'x-bench-key': k } }); if (r.status === 404) mark('mt-ct', 0);
        if (r.ok) { await loadBench(await unpack(await r.arrayBuffer())); got = true; IO.prev = null; IO.csig = benchSig(); IO.sig = ''; IO.cs = Number(r.headers.get('x-bench-time')) || ct; flag(true); stat('Online copy from ' + when(IO.cs)); toast('Your bench, from the copy kept online.'); }
      } catch (e) {}
      if (!got && IO.prev) try { await loadBench(last.state); IO.prev = null; IO.ls = last.time; if (ct >= last.time) { IO.csig = benchSig(); IO.cs = ct; } else IO.cneed = true; stat('Autosaved ' + when(last.time)); toast('Your bench, as you left it.'); } catch (e) {} }
    opened(); return; }
  try { const r = await fetch(IO.api + '/' + m[1]); if (!r.ok) throw 0; await loadBench(await unpack(await r.arrayBuffer())); toast('This is your own copy. Change what you like.'); } catch (e) { showGallery(); toast('That link has no bench behind it any more.'); } opened();
})();
/* ---------- the tools as they were left: which one is in each slot, and each one's bit, size, nail length and how it is held; the saw's angle, the chisel's stop, the gauge and the finish.
   Kept in this browser, not with the bench, so that a shared bench does not set anyone's tools. Anything that no longer fits a tool is dropped. */
function keepTools() {
  try { localStorage.setItem('mt-tools', JSON.stringify({ slot: SB.slot, bit: SB.bit, size: SB.size, nlen: SB.nlen, grip: SB.grip, ang: SB.ang, lean: SB.lean, stop: SB.stop, thru: SB.thru, gauge: SB.gauge, fin: SB.fin, sqFlip: !!SB.sqFlip })); } catch (e) {}
}
function toolsBack() {
  let o = null; try { o = JSON.parse(localStorage.getItem('mt-tools') || 'null'); } catch (e) {} if (!o || typeof o !== 'object') return;
  const idx = (m, list) => { if (!m || typeof m !== 'object') return; for (const id in m) { const t = TB[id], n = t && t[list]; if (n && Number.isInteger(m[id]) && m[id] >= 0 && m[id] < n.length) SB[list === 'bits' ? 'bit' : list === 'sizes' ? 'size' : 'nlen'][id] = m[id]; } };
  if (o.slot && typeof o.slot === 'object') for (const s in SB.slot) { const t = TB[o.slot[s]]; if (t && t.slot === s) SB.slot[s] = t.id; }
  idx(o.bit, 'bits'); idx(o.size, 'sizes'); idx(o.nlen, 'lens');
  if (o.grip && typeof o.grip === 'object') for (const id in o.grip) { const g = o.grip[id]; if (TB[id] && Array.isArray(g) && g.length === 2 && g.every(Number.isFinite)) SB.grip[id] = g; }
  for (const k of ['ang', 'lean']) if (Number.isInteger(o[k]) && o[k] >= 0 && o[k] < SAW_ANGLES.length) SB[k] = o[k];
  if (Number.isFinite(o.stop) && o.stop > 0 && o.stop < 50) SB.stop = o.stop; if (Number.isFinite(o.gauge) && o.gauge > 0 && o.gauge < 50) SB.gauge = o.gauge;
  if (FINS[o.fin]) SB.fin = o.fin; SB.thru = o.thru === true; SB.sqFlip = o.sqFlip === true;
}
toolsBack(); window.addEventListener('pagehide', keepTools); document.addEventListener('visibilitychange', () => { if (document.hidden) keepTools(); });
