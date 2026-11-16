// Kerf · The measuring tools at work: hooked on an end of the part under the pointer, reading along it to the pointer, and a click or a typed length leaves a pencil line there.
'use strict';
/* As a carpenter uses one: the hook over the end of the part, the blade along the face the pointer is on (by its edge, if the face is wide enough), the case's mouth at the
   pointer. It reads from the hook. Wood and steel are hard: the blade lies on the face, never in it (tapeLay can also take it over an edge).
   In the hand the model is split: the case (its own shapes, the blade and hook left out), the hook (cut from the model's steel), and the blade, a strip made afresh each frame
   along the path. The strip is printed by a shader from how far along it each point is, so the figure at the case's mouth is the reading. The whole model, blade out 14 cm,
   is kept for the tool's picture in the chest. Model: mouth at x = 0, base at y = 0, the blade 0.2 up, the inside of the hook at x = 14, its lip 0.64 below the base. */
const TAPE = { hook: null, blade: null, ink: null, dots: [], len: 0, N: 6, inp: null, base: '', plan: null, rows: [], LET: 170 };

function tapeDigits() {                                      // the figures 0 to 9 side by side, white on nothing, for the shader to pick from
  const c = document.createElement('canvas'), w = 40, h = 64; c.width = w * 10; c.height = h; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.font = 'bold 58px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < 10; i++) x.fillText(String(i), i * w + w / 2, h / 2 + 3);
  const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t;
}
const TAPE_PRINT = `
uniform sampler2D uDig; varying vec2 vTp;
float tLine(float s, float step, float hw) {                 // a line at every multiple of step, hw half its width; it fades away when they come closer than a few pixels
  float fw = max(fwidth(s), 1e-5), d = abs(s - step * floor(s / step + 0.5));
  return clamp((max(hw, fw * 0.5) - d) / fw + 0.5, 0.0, 1.0) * clamp((step / fw - 3.0) / 3.0, 0.0, 1.0);
}
float tNum(float s, float t, float unit, float t0, float h, float w) {   // the count of units, printed across the place it marks
  float k = floor(s / unit + 0.5); if (k < 1.0) return 0.0;
  float n = k >= 100.0 ? 3.0 : k >= 10.0 ? 2.0 : 1.0, x = s - (k * unit - n * w * 0.5), i = floor(x / w), y = (t - t0) / h;
  if (x < 0.0 || i >= n || y < 0.0 || y > 1.0) return 0.0;
  float p = n - 1.0 - i, d = mod(floor((k + 0.5) / (p > 1.5 ? 100.0 : p > 0.5 ? 10.0 : 1.0)), 10.0);
  return texture2D(uDig, vec2((d + fract(x / w)) / 10.0, y)).a * clamp((w / max(fwidth(s), 1e-5) - 2.0) / 2.0, 0.0, 1.0);
}`;
function tapeInk(paint) {                                    // the blade: its enamel, with millimetres along one edge and sixteenths of an inch along the other. uv: (how far from the hook, across)
  const m = paint.clone(); m.name = 'tape_print'; m.map = m.normalMap = m.roughnessMap = m.metalnessMap = null; m.vertexColors = false; m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide;
  const dig = tapeDigits();
  m.onBeforeCompile = sh => {
    sh.uniforms.uDig = { value: dig };
    sh.vertexShader = 'varying vec2 vTp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTp = uv;');
    sh.fragmentShader = TAPE_PRINT + '\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { float s = vTp.x, t = vTp.y, e1 = t + 0.95, e2 = 0.95 - t, si = s / 2.54;
    float black = max(max(tLine(s, 0.1, 0.007) * step(e1, 0.2), tLine(s, 0.5, 0.009) * step(e1, 0.32)), tLine(s, 1.0, 0.013) * step(e1, 0.52));
    black = max(black, max(max(tLine(si, 0.0625, 0.0028) * step(e2, 0.13), tLine(si, 0.125, 0.003) * step(e2, 0.19)), max(tLine(si, 0.25, 0.0035) * step(e2, 0.25), max(tLine(si, 0.5, 0.004) * step(e2, 0.33), tLine(si, 1.0, 0.005) * step(e2, 0.52)))));
    black = max(black, tNum(s, t, 1.0, -0.38, 0.36, 0.15));
    float red = tNum(s, t, 2.54, 0.02, 0.36, 0.15);
    diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.03, 0.025, 0.02), black), vec3(0.5, 0.012, 0.008), red); }`);
  };
  m.customProgramCacheKey = () => 'tape_print'; return m;
}
function keepTris(geo, keep) {                               // the same shapes with only the triangles keep(xs) says yes to
  const g = geo.clone(), pos = g.attributes.position, I = geo.index.array, out = [];
  for (let i = 0; i < I.length; i += 3) if (keep(pos.getX(I[i]), pos.getX(I[i + 1]), pos.getX(I[i + 2]))) out.push(I[i], I[i + 1], I[i + 2]);
  g.setIndex(out); g.computeBoundingSphere(); return out.length ? g : null;
}
whenModels(() => {
  const g = tools.tape; if (!g) return; const whole = g.children.filter(c => c.isMesh);
  const hook = new THREE.Group(); hook.visible = false; scene.add(hook); TAPE.hook = hook;
  for (const c of whole) { c.userData.loose = true; c.visible = false;                                       // the whole model: for the picture in the chest only
    const cs = keepTris(c.geometry, (a, b, d) => Math.max(a, b, d) < 0); if (cs) { const m = new THREE.Mesh(cs, c.material); m.castShadow = c.castShadow; m.receiveShadow = true; g.add(m); }
    const hk = keepTris(c.geometry, (a, b, d) => Math.min(a, b, d) > 12.3); if (hk) { hk.translate(-14, 0, 0); hk.computeBoundingSphere(); const m = new THREE.Mesh(hk, c.material); m.castShadow = true; m.receiveShadow = true; hook.add(m); } }
  const paint = MODEL.mats.find(m => m.name === 'paint_yellow'); if (!paint) return; TAPE.ink = tapeInk(paint); MODEL.mats.push(TAPE.ink);
  const n = TAPE.N * 2, geo = new THREE.BufferGeometry(), idx = [];
  for (const [name, w] of [['position', 3], ['normal', 3], ['uv', 2]]) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage));
  for (let i = 0; i < TAPE.N - 1; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); geo.setIndex(idx);
  const blade = TAPE.blade = new THREE.Mesh(geo, TAPE.ink); blade.frustumCulled = false; blade.castShadow = true; blade.receiveShadow = true; blade.visible = false; scene.add(blade);
});
const tapeHide = () => { if (TAPE.hook) TAPE.hook.visible = false; if (TAPE.blade) TAPE.blade.visible = false; };

/* ---------- where the measure is taken: along the part under the pointer, from the end the hook has caught; and where a click leaves a pencil line.
   A pointer cannot be held to a millimetre when a millimetre is half a pixel wide, so the pointer sets the reading in steps that are a few pixels apart at the size the part is seen
   (a centimetre from across the bench, a millimetre close in), and it is drawn to the lengths that matter: a pencil line already on the part, a length on the plan's cut list.
   The arrow keys and a typed length set it exactly, whatever the view. */
const boxy = p => p && !p.gone && p.st.kind === 'box';
const TAPE_HW = 0.95, TSTEP = [0.1, 0.2, 0.5, 1, 2, 5, 10];   // half the blade's width; the steps the pointer can move the reading in, in centimetres
const TL = V3(0, 0, 0), TW = V3(0, 0, 0), TQI = new THREE.Quaternion();
function inBox(p, w) { const l = p.mesh.worldToLocal(TL.copy(w)); return Math.abs(l.x) < p.hx && Math.abs(l.y) < p.hy && Math.abs(l.z) < p.hz; }
const wmm = cm => { const v = Math.round(cm * 100) / 10; return Number.isInteger(v) ? String(v) : v.toFixed(1); };   // a length in millimetres, no ".0" when it is whole
const sizeOf = p => cmS(p.L) + ' cm long, ' + (p.st.kind === 'box' ? wmm(p.hz * 2) + ' × ' + wmm(p.hy * 2) : 'Ø' + wmm(p.hy * 2)) + ' mm';
/* What the pointer is on: { p, l: where, in the part's own measure, f: the axis the face looks along, fs: which way }, or { p, end: true } on an end, or null. */
function tapeFace(pk) {
  const p = pk ? pk.object.userData.p : null; if (!p || p.gone) return null;
  const l = p.mesh.worldToLocal(TL.copy(pk.point)).clone(), nl = pickN(pk).clone().applyQuaternion(TQI.copy(p.mesh.quaternion).invert());
  const f = [0, 1, 2].reduce((a, i) => Math.abs(nl.getComponent(i)) > Math.abs(nl.getComponent(a)) ? i : a, 0); if (f === 0 && Math.abs(nl.x) > 0.7) return { p, end: true };
  return { p, l, f, fs: Math.sign(nl.getComponent(f)) || 1 };
}
const tapeLat = fc => fc.p.st.kind === 'box' ? (fc.f === 1 ? 2 : 1) : -1;          // the axis across the face the pointer is on; a dowel has none
/* The line the blade lies on, in the part's own measure: { p, f, fs, ax: the axis it measures along (0 the length, else across the face), base: a point on it, lu: where the pointer is along it, Y, Z }.
   Along the part (ax 0): by the edge of the face nearest the pointer if the face is wide enough, else down its middle; on a round part, through the pointer. On a part with an end
   sawn at an angle it lies down the middle of the wide face, because lengths are reckoned along the middle of a part: the plan's, and the saw's.
   Across the part: straight over the face from one long edge to the other, where the pointer is along it. */
function tapeLine(fc, ax) {
  const p = fc.p, l = fc.l, f = fc.f, fs = fc.fs, h = [p.hx, p.hy, p.hz], box = p.st.kind === 'box';
  if (ax) { const sk = ax === 2 ? Math.max(Math.abs(Math.tan(p.skL)), Math.abs(Math.tan(p.skR))) * p.hz : 0, room = Math.max(0, p.hx - sk - TAPE_HW - 0.1);      // clear of an end sawn at an angle, where the face is narrower
    const base = V3(clamp(l.x, -room, room), 0, 0).setComponent(f, fs * h[f]); return { p, f, fs, ax, base, lu: l.getComponent(ax), Y: base.y, Z: base.z }; }
  let Y = l.y, Z = l.z;
  if (!box) { const r = Math.hypot(l.y, l.z) || p.hy, k = (2 * r - Math.sqrt(Math.max(0, r * r - TAPE_HW * TAPE_HW))) / r; Y *= k; Z *= k; }   // a flat blade on a round part stands off it by the curve under its width
  else { const lat = f === 1 ? 2 : 1, room = h[lat] - TAPE_HW - 0.05, lv = room > 0.3 && !(f === 1 && (p.skL || p.skR)) ? Math.sign(l.getComponent(lat) || 1) * room : 0, fc2 = fs * h[f]; if (f === 1) { Y = fc2; Z = lv; } else { Y = lv; Z = fc2; } }
  return { p, f, fs, ax: 0, base: V3(0, Y, Z), lu: l.x, Y, Z };
}
const tapeAt = (ln, u) => ln.base.clone().setComponent(ln.ax, u);                     // a place on the line, in the part's own measure
function tapeSpan(ln, sg) {                                  // on that line, from the edge sg (+1 the far side along its axis): where the hook sits, how long the part is there, and off: how much further that is than along the middle of the part
  const p = ln.p; if (ln.ax) { const h = [p.hx, p.hy, p.hz][ln.ax]; return { ex: sg * h, L: 2 * h, off: 0 }; }
  const box = p.st.kind === 'box', endAt = s => s * p.hx + (box ? Math.tan(s > 0 ? p.skR : p.skL) * ln.Z : 0), ex = endAt(sg); return { ex, L: sg * (ex - endAt(-sg)), off: sg * (ex - sg * p.hx) };
}
/* Can the hook catch that edge? Its lip hangs just past the edge and a little below the face, so the edge must be clear: not butted against another part, not standing on the bench. */
function tapeFree(ln, sg) {
  const p = ln.p, s = tapeSpan(ln, sg), w = p.mesh.localToWorld(tapeAt(ln, s.ex + sg * 0.15).addScaledVector(V3(0, 0, 0).setComponent(ln.f, ln.fs), -0.3));
  return w.y > 0.02 && !SB.pieces.some(q => q !== p && !q.gone && q.box.containsPoint(w) && inPart(q, w));
}
/* The tape laid on that line, hooked on the edge sg, reading d: { p, ln, sg, d, x: where the mark is along the line's axis, ex, L, a, b: the hook's spot and the mark's, each { pt, p, n } }. */
function tapeRead(ln, sg, d, more) {
  const p = ln.p, s = tapeSpan(ln, sg); d = clamp(d, 0.05, Math.max(0.05, s.L - 0.05)); const x = s.ex - sg * d;
  const n = (p.st.kind === 'box' ? V3(0, 0, 0).setComponent(ln.f, ln.fs) : V3(0, ln.Y, ln.Z).normalize()).applyQuaternion(p.mesh.quaternion), at = u => p.mesh.localToWorld(tapeAt(ln, u));
  return Object.assign({ p, ln, sg, d, x, ex: s.ex, L: s.L, off: s.off, a: { pt: at(s.ex), p, n }, b: { pt: at(x), p, n }, note: '', step: 0 }, more);
}
function tapeLens(p) {                                       // the lengths the plan asks for in this part's timber: the tape is drawn to them
  if (!SB.plan) return []; if (TAPE.plan !== SB.plan) { TAPE.plan = SB.plan; TAPE.rows = cutList(SB.plan); } return TAPE.rows.filter(r => sameStock(r.st, p.st)).map(r => r.L);
}
function tapePoint(ln, sg, sp) {                             // the reading the pointer asks for: the nearest step, unless something worth catching is as near. { d, note, step }
  const p = ln.p, raw = sg * (sp.ex - ln.lu), ppc = pxPerCm(p, tapeAt(ln, ln.lu), ln.ax); let step = TSTEP.find(s => s * ppc >= 4) || 10; while (step > 0.1 && step * 2 > sp.L) step = TSTEP[TSTEP.indexOf(step) - 1];
  let d = Math.round(raw / step) * step, note = ''; if (d > sp.L - 0.05) d = Math.floor((sp.L - 0.05) / step) * step; if (d < step) d = Math.min(step, sp.L / 2);
  let best = Math.min(step * 0.75, 7 / ppc); const tryAt = (v, say) => { const e = Math.abs(v - raw); if (v > 0.05 && v < sp.L - 0.05 && e < best) { best = e; d = v; note = say; } };      // what is worth catching wins over the steps beside it, but leaves each of them some room
  if (!ln.ax) { for (const m of p.marks) if (!m.along) tryAt(sg * (sp.ex - m.x), m.kind ? 'on your mark' : 'on the pencil line'); for (const v of tapeLens(p)) tryAt(v + sp.off, 'a length on the cut list'); }      // the plan's lengths are along the middle of the part
  else if (ln.ax === 2) for (const m of p.marks) if (m.along) tryAt(sg * (sp.ex - m.z), 'on the pencil line');
  return { d: Math.round(d * 100) / 100, note, step };
}
const tapeTyped = () => { const v = TAPE.inp ? parseFloat(TAPE.inp.value.replace(',', '.')) : NaN; return isFinite(v) ? Math.round(v * 100) / 100 : null; };   // the length in the box: typed in centimetres, to a tenth of a millimetre
/* Which edge the hook catches. As a tape is used: the hook goes on the edge nearest where the hand comes onto the wood, and the blade runs out the way the hand pulls.
   So the hook starts on the nearer end, and the way the pointer has gone since it came onto the part, along the part or across it, says what is measured: the hook is then on the
   edge nearest where it came on, that way. It changes over only when the other way is clearly the greater, so a hand that wanders does not flip it. It only catches an edge it can
   hang on (tapeFree). C takes it to the next edge, and there it stays. */
function tapeAxisScreen(fc, ax) {                            // which way, on the screen, the part's axis ax runs at the pointer. [dx, dy], about one pixel a pixel
  const p = fc.p, A = p.mesh.localToWorld(fc.l.clone().setComponent(ax, fc.l.getComponent(ax) - 0.5)).project(camera), B = p.mesh.localToWorld(fc.l.clone().setComponent(ax, fc.l.getComponent(ax) + 0.5)).project(camera);
  return [(B.x - A.x) * window.innerWidth / 2, -(B.y - A.y) * window.innerHeight / 2];
}
function tapeHook(fc, hk) {                                  // the hook for this frame: kept, changed over, or begun
  const p = fc.p, lat = tapeLat(fc), near = (ax, l) => { const s = Math.sign(l.getComponent(ax)) || 1, ln = tapeLine(fc, ax); return tapeFree(ln, s) || !tapeFree(ln, -s) ? s : -s; };
  if (!hk || hk.p !== p || (hk.ax && hk.ax !== lat)) return { p, ax: 0, sg: near(0, fc.l), sx: mouse.cx, sy: mouse.cy, l0: fc.l.clone() };
  if (hk.pin || lat < 0) return hk;
  const mx = mouse.cx - hk.sx, my = mouse.cy - hk.sy; if (Math.hypot(mx, my) < 14) return hk;
  const along = tapeAxisScreen(fc, 0), across = tapeAxisScreen(fc, lat), ca = Math.abs(mx * along[0] + my * along[1]) / (Math.hypot(...along) || 1), cb = Math.abs(mx * across[0] + my * across[1]) / (Math.hypot(...across) || 1);
  const ax = hk.ax ? (ca > 1.5 * cb ? 0 : lat) : (cb > 1.5 * ca ? lat : 0); return ax === hk.ax ? hk : Object.assign({}, hk, { ax, sg: near(ax, hk.l0) });
}
/* The pointer has gone off the wood while the tape is out. A tape in the hand does not spring back because the hand strays: the hook stays where it is and the blade stays
   on the line it was on, read where the pointer is nearest that line, up to the far end of the part. It goes back in only when the pointer is well away (TAPE.LET pixels). */
const HP = V3(0, 0, 0), HD = V3(0, 0, 0), HW = V3(0, 0, 0);
function tapeHold(last) {
  const ln = last.ln, p = ln.p; if (p.gone) return null; const h = [p.hx, p.hy, p.hz][ln.ax], O = ray.ray.origin, E = ray.ray.direction;
  p.mesh.localToWorld(HP.copy(tapeAt(ln, 0))); HD.set(0, 0, 0).setComponent(ln.ax, 1).applyQuaternion(p.mesh.quaternion); HW.copy(HP).sub(O);
  const b = HD.dot(E), den = 1 - b * b; if (den < 1e-4) return null; const u = (b * E.dot(HW) - HD.dot(HW)) / den;      // the place on the blade's line nearest the line of sight
  const near = HW.copy(HP).addScaledVector(HD, clamp(u, -h, h)).project(camera), off = Math.hypot((near.x + 1) / 2 * window.innerWidth - mouse.cx, (1 - near.y) / 2 * window.innerHeight - mouse.cy); if (off > TAPE.LET) return null;
  const l2 = Object.assign({}, ln, { lu: clamp(u, -h, h) }), sp = tapeSpan(l2, last.sg), r = tapePoint(l2, last.sg, sp), a = tapeRead(l2, last.sg, r.d, r);
  const reach = tool().reach; if (reach && a.d > reach) return tapeRead(l2, last.sg, reach, { note: 'the rule ends here', what: last.what });
  a.what = last.what; a.past = Math.abs(u) > h; if (a.past) a.note = 'the end of the part'; a.off = off; return a;
}
/* What the tape is doing this frame. While a length is being typed, the tape lies on the part it was last on and shows where that length comes to. */
function tapeAim(pk) {
  const typing = !!TAPE.inp && document.activeElement === TAPE.inp, last = SB.tLast && !SB.tLast.p.gone ? SB.tLast : null;
  const fc = tapeFace(pk);
  if (!typing && last && (!fc || (fc.end && fc.p === last.p)) && !(SB.fine != null && SB.fineP === last.p)) { const held = tapeHold(last); if (held) { SB.tOver = last.p; SB.tStray = Math.max(SB.tStray || 0, held.off); return SB.tLast = held; } }      // off the wood, the tape stays out
  const over = fc && !fc.end ? fc.p : null, came = over && (over !== SB.tOver || (SB.tStray || 0) > 20); SB.tOver = over; if (over) SB.tStray = 0;      /* back on the wood after the hand went well clear of the blade: it is coming on again, and hooks afresh. A slip off and straight back keeps the hook */ let ln, hk = SB.tHook;
  if (typing || !fc || fc.end) { if (fc && fc.end && !typing) return fc; if (!last || (!typing && (SB.fine == null || SB.fineP !== last.p))) return null; ln = last.ln; hk = { p: last.p, ax: last.ln.ax, sg: last.sg }; }
  else { const fine = SB.fine != null && SB.fineP === fc.p; if (came && !fine && hk && !hk.pin) hk = null; if (!(fine && hk && hk.p === fc.p)) hk = SB.tHook = tapeHook(fc, hk); ln = tapeLine(fc, hk.ax); }      // coming onto the part afresh, the hand puts the hook on afresh
  const p = ln.p, sp = tapeSpan(ln, hk.sg), what = ln.ax === 1 ? 'thick' : ln.ax === 2 ? 'wide' : 'long'; if (sp.L < 0.3) return { p, end: true };
  let a;
  if (typing) { const v = tapeTyped(), ok = v != null && v > 0 && v < sp.L; TAPE.inp.classList.toggle('bad', v != null && !ok); a = tapeRead(ln, hk.sg, ok ? v : last.d, { note: ok ? 'typed' : '' }); }
  else if (SB.fine != null && SB.fineP === p) a = tapeRead(ln, hk.sg, SB.fine, { note: 'set by hand' });
  else { const r = tapePoint(ln, hk.sg, sp); a = tapeRead(ln, hk.sg, r.d, r); }
  const reach = tool().reach; if (reach && a.d > reach) a = tapeRead(ln, hk.sg, reach, { note: 'the rule ends here' });      // a rule is as long as it is
  a.what = what; return SB.tLast = a;
}
function tapeMark(a) {                                       // where the measure reads: the tape leaves a crow's foot at the edge of its blade, the square and the ruler a line across. Either remembers which end it was measured from. Says whether it drew one
  if (!a || a.end || a.p.gone || a.past) return false; const p = a.p, ln = a.ln;
  if (ln.ax) {                                                                                                                                 // across the part: a line along it at that width, which the rip saw takes to; through its thickness, nothing can be drawn
    if (ln.ax !== 2 || ln.f !== 1) { toast(cmS(a.d) + ' cm across. Nothing is drawn on a face this narrow: lines along a part go on its wide face.'); return false; }
    if (p.marks.some(m => m.along && Math.abs(m.z - a.x) < 0.05)) { toast('There is a line there already, ' + cmS(a.d) + ' cm from the edge.'); return false; }
    addMark(p, { z: a.x, along: true, w: TB.pencil.lw || 0.07, from: a.sg }); scratch(); toast('A line along the part, ' + cmS(a.d) + ' cm from the edge. A rip saw (the ryoba, C to rip) takes to it.'); return true; }
  if (p.marks.some(m => !m.along && Math.abs(m.x - a.x) < 0.05)) { toast('There is a mark there already, ' + cmS(a.d) + ' cm from the end.'); return false; }
  const hw = tool().edge; if (!hw || p.st.kind !== 'box') { addMark(p, { x: a.x, w: TB.pencil.lw || 0.07, from: a.sg, f: ln.f, fs: ln.fs, xo: 1 }); scratch(); return true; }      // a square draws its own line; round a dowel the pencil goes right round
  const c = ln.f === 2 ? ln.Y : ln.Z, hl = ln.f === 2 ? p.hy : p.hz, cen = Math.abs(c) > 0.01 ? Math.sign(c) * Math.max(0, hl - hw - 0.05) : 0, lz = cen ? cen - Math.sign(cen) * hw : hl > hw + 0.5 ? hw : 0;      // the point of the V at the edge of the blade, or of the rule, that is toward the middle of the face
  addMark(p, { x: a.x, w: TB.pencil.lw || 0.07, from: a.sg, kind: 1, f: ln.f, fs: ln.fs, lz, ld: cen ? -Math.sign(cen) : 1 }); scratch();
  toast('Marked at ' + cmS(a.d) + ' cm. Next the pencil or the knife (key 3): it brings a square to the mark: drag along it to draw the line across, and the saw takes to that line.'); return true;
}
function tapeSwap() {                                        // the hook taken to the next edge it can catch: the other end, then each long edge, round again. It stays there
  const l = SB.tLast && !SB.tLast.p.gone ? SB.tLast : null; if (!l) { toast('Point the tape along a part first.'); return; }
  const hk = SB.tHook && SB.tHook.p === l.p ? SB.tHook : { ax: l.ln.ax, sg: l.sg }, fc = { p: l.p, l: tapeAt(l.ln, l.ln.lu), f: l.ln.f, fs: l.ln.fs }, lat = tapeLat(fc);
  const all = [[0, -1], [0, 1]].concat(lat > 0 ? [[lat, -1], [lat, 1]] : []), i = all.findIndex(e => e[0] === hk.ax && e[1] === hk.sg);
  for (let k = 1; k <= all.length; k++) { const [ax, sg] = all[(i + k) % all.length], ln = tapeLine(fc, ax); if (tapeFree(ln, sg) || k === all.length) { SB.tHook = { p: l.p, ax, sg, pin: true }; SB.fine = null; return; } }
}
function tapeType() {                                        // Enter: the length box, with the reading in it ready to be typed over
  const inp = TAPE.inp, l = SB.tLast && !SB.tLast.p.gone ? SB.tLast : null; if (!inp || !inp.isConnected) return; if (!l) { toast('Point the tape along a part first.'); return; } inp.value = cmS(l.d); inp.focus(); inp.select();
}
function tapeEnter() {                                       // the typed length marked. Says whether the box is done with
  const inp = TAPE.inp, l = SB.tLast && !SB.tLast.p.gone ? SB.tLast : null, d = tapeTyped(); if (!l) { toast('Point the tape along a part first.'); return true; } if (d == null) return true;
  const sg = l.sg, L = Math.min(tapeSpan(l.ln, sg).L, tool().reach ? tool().reach + 0.001 : 1e9); if (!(d > 0 && d < L)) { toast('The part is ' + cmS(L) + ' cm ' + (l.ln.ax ? 'across' : 'long') + ' there.'); inp.select(); return false; }
  SB.fine = d; SB.fineP = l.p; tapeMark(SB.tLast = tapeRead(l.ln, sg, d, { note: 'typed' })); inp.value = ''; inp.classList.remove('bad'); return true;
}
function tapeOpts(o) {                                       // under the toolbar: a box to type the length in, and the other end
  const inp = TAPE.inp = mk('input', 'words len'); inp.type = 'text'; inp.inputMode = 'decimal'; inp.maxLength = 7; inp.placeholder = 'length'; inp.setAttribute('aria-label', 'Length to mark, in centimetres from the hooked end');
  inp.oninput = () => { const v = inp.value.replace(/[^0-9.,]/g, ''); if (v !== inp.value) inp.value = v; };
  inp.onkeydown = e => { if (e.key === 'Enter') { if (!tapeEnter()) e.stopPropagation(); } else if (e.key === 'Escape') { inp.value = ''; inp.classList.remove('bad'); } };
  const go = mk('button', 'mini wide', 'Mark it (Enter)'); go.type = 'button'; go.title = 'Draw a pencil line at the typed length from the hooked end'; go.onclick = () => { if (tapeTyped() == null) { tapeType(); return; } go.blur(); tapeEnter(); };
  const sw = mk('button', 'mini wide', 'Hook another edge (C)'); sw.type = 'button'; sw.title = 'Measure from the other end, or across the part from one of its long edges'; sw.onclick = () => { sw.blur(); tapeSwap(); };
  o.append(mk('span', 'val', 'Mark at'), inp, mk('span', 'val', 'cm from the hook'), go, sw);
}
function tapeKey(k, e) {                                     // Enter: type a length, in centimetres. C: the other end. ← → move the line a millimetre the way the arrow points (with Shift, a centimetre). Says whether the key was the tape's
  const a = SB.tAim && !SB.tAim.end ? SB.tAim : null;
  if (k === 'enter') { tapeType(); return true; }
  if (k === 'c') { tapeSwap(); return true; }
  if ((k === 'arrowleft' || k === 'arrowright') && a) {
    const u = TL.copy(a.a.pt).project(camera), v = TW.copy(a.b.pt).project(camera), dx = (v.x - u.x) * window.innerWidth, dy = (v.y - u.y) * window.innerHeight;
    const up = (Math.abs(dx) >= Math.abs(dy) * 0.5 && dx < 0 ? -1 : 1) * (k === 'arrowright' ? 1 : -1), q = e && e.shiftKey ? 1 : 10;      // seen running right to left, the reading grows to the left
    SB.fine = clamp((up > 0 ? Math.floor(a.d * q + 1e-6) + 1 : Math.ceil(a.d * q - 1e-6) - 1) / q, 0.1, a.L - 0.1); SB.fineP = a.p; return true; }
  return false;
}
/* What the tape has to say, for the label that stands over it: the reading, then how far it is to the other end, then the tool's own measure and why it stopped there. */
function tapeSays(a, unit) {
  const u = inUnit(a.d, unit), more = [u, a.note === 'on the pencil line' || a.note === 'on your mark' || a.note === 'a length on the cut list' || a.note === 'the rule ends here' || a.note === 'the end of the part' ? a.note : ''].filter(Boolean).join(' · ');
  const across = a.ln.ax === 2 ? 'across the width · ' : a.ln.ax === 1 ? 'through the thickness · ' : '';
  return cmS(a.d) + ' cm\n' + (Math.abs(a.off) > 0.005 ? cmS(a.d - a.off) + ' cm along the middle of the part\n' : '') + across + cmS(a.L - a.d) + ' cm to the other ' + (a.ln.ax ? 'edge' : 'end') + (more ? '\n' + more : '');      // along the edge of a mitred part the tape reads longer or shorter than the part is reckoned
}
function tapeKeys(a) {                                       // the line of keys at the foot of the screen says what can be done from here
  const s = a && !a.end ? (tool().edge ? 'Click: mark it here' : 'Click: pencil line here') + ' · ← →: 0.1 cm · Enter: type the length · C: hook another edge · ' + (a.step > 0.1 ? 'pointer steps ' + cmS(a.step) + ' cm at this distance, zoom in for finer · ' : '') + 'this part: ' + sizeOf(a.p) : TAPE.base;
  if (s && el.keys.textContent !== s) el.keys.textContent = s;
}
/* Where a label can stand on the screen so as not to cover a tool: over the top of it. In pixels. */
const TBX = new THREE.Box3(), TC = V3(0, 0, 0);
function toolTop(g, at) {
  let bb = g.userData.bb; if (!bb) { bb = new THREE.Box3();                                                   // the box round what is seen of it, found once. From the triangles, not the points: the tape's case shares its points with the blade it has lost
    for (const c of g.children) if (c.isMesh && c.visible) { const pos = c.geometry.attributes.position, ix = c.geometry.index, n = ix ? ix.count : pos.count; TBX.makeEmpty(); for (let i = 0; i < n; i++) TBX.expandByPoint(TC.fromBufferAttribute(pos, ix ? ix.getX(i) : i)); if (!TBX.isEmpty()) bb.union(TBX.applyMatrix4(c.matrix)); }
    if (bb.isEmpty()) bb.setFromCenterAndSize(V3(0, 0, 0), V3(1, 1, 1)); g.userData.bb = bb; }
  const W = window.innerWidth, H = window.innerHeight; let top = (1 - TC.copy(at).project(camera).y) / 2 * H; const x = (TC.x + 1) / 2 * W;
  for (let i = 0; i < 8; i++) { TC.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(g.matrixWorld).project(camera); if (TC.z < 1) top = Math.min(top, (1 - TC.y) / 2 * H); }
  return [clamp(x, 120, W - 120), Math.max(84, top - 10)];
}

/* ---------- the blade's path */
function knee(s, T) {                                        // leaving s along its face toward T: where it comes to the face's edge, if T is lower than the face (else it can rise straight off it). {pt, out}
  if (!boxy(s.p) || s.n.dot(TW.copy(T).sub(s.pt)) > -0.05) return null;
  const p = s.p, h = [p.hx, p.hy, p.hz], A = p.mesh.worldToLocal(s.pt.clone()), Tl = p.mesh.worldToLocal(T.clone()), nl = s.n.clone().applyQuaternion(TQI.copy(p.mesh.quaternion).invert());
  const f = [0, 1, 2].reduce((a, i) => Math.abs(nl.getComponent(i)) > Math.abs(nl.getComponent(a)) ? i : a, 0); Tl.setComponent(f, A.getComponent(f)); const D = Tl.clone().sub(A);
  if (D.lengthSq() < 1e-8) { for (let i = 0; i < 3; i++) if (i !== f && Math.abs(A.getComponent(i)) > h[i] - 0.03) D.setComponent(i, Math.sign(A.getComponent(i))); if (D.lengthSq() < 1e-8) return null; D.multiplyScalar(1e-6); }
  let t = 1; for (let i = 0; i < 3; i++) { const d = D.getComponent(i); if (i === f || Math.abs(d) < 1e-9) continue; t = Math.min(t, Math.max(0, (Math.sign(d) * h[i] - A.getComponent(i)) / d)); }
  const E = A.addScaledVector(D, t); return { pt: p.mesh.localToWorld(E), out: D.normalize().applyQuaternion(p.mesh.quaternion) };
}
function tapePath(a, b) {                                    // the points the blade passes over, hook first, and its length along them
  const ka = knee(a, b.pt), kb = knee(b, ka ? ka.pt : a.pt), pts = [a.pt]; if (ka) pts.push(ka.pt); if (kb) pts.push(kb.pt); pts.push(b.pt);
  let len = 0; for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]); return { pts, ka, kb, len };
}
const flatTo = (v, n) => v.addScaledVector(n, -v.dot(n));   // laid into the plane that looks along n

/* Laid out from a (the hook) to b (the case's mouth). Everything is put where it goes at once, not eased there, or the hook would slide off its point. Gives the length it reads. */
const TX = V3(0, 0, 0), TY = V3(0, 0, 0), TZ = V3(0, 0, 0), TQ = new THREE.Quaternion(), TU = V3(0, 0, 0);
function tapeLay(a, b) {
  const P = tapePath(a, b), pts = P.pts, n = pts.length;
  // the case: on the face under b, its mouth at b, turned toward where the blade goes
  flatTo(TX.copy(pts[n - 2]).sub(b.pt), b.n); if (TX.lengthSq() < 1e-6) flatTo(TX.setFromMatrixColumn(camera.matrixWorld, 0).negate(), b.n); TX.normalize();
  TY.copy(b.n); TZ.crossVectors(TX, TY); TQ.setFromRotationMatrix(M4.makeBasis(TX, TY, TZ));
  const caseX = TX.clone(), mouth = n === 2 && P.len < 1.7 ? a.pt.clone().addScaledVector(caseX, -1.7) : b.pt;          // shorter than the hook, the blade cannot go back into the case: the hook stops at the mouth
  toolPose('tape', mouth, TQ, 1e4, mouth, b.n); tools.tape.userData.fix = true;
  // the hook: its lip over the edge if there is an edge there, otherwise resting on the face, the end of the blade lifted by it
  flatTo(TU.copy(pts[1]).sub(a.pt), a.n); if (TU.lengthSq() < 1e-6) TU.copy(caseX).negate(); TU.normalize();
  const lip = SV[4].copy(a.pt).addScaledVector(TU, -0.05).addScaledVector(a.n, -0.3), lift = boxy(a.p) ? (inBox(a.p, lip) ? 0.66 : 0) : 0.66;
  if (TAPE.hook) { TX.copy(TU).negate(); TY.copy(a.n); TZ.crossVectors(TX, TY); TAPE.hook.quaternion.setFromRotationMatrix(M4.makeBasis(TX, TY, TZ)); TAPE.hook.position.copy(a.pt).addScaledVector(a.n, lift); TAPE.hook.visible = true; }
  // the blade: hook, the edges it goes over (just clear of them), the mouth, and a little way into the case
  const Q = [a.pt.clone().addScaledVector(a.n, lift + 0.21)], S = [0], U = [a.n]; let s = 0;
  for (const [k, nn] of [[P.ka, a.n], [P.kb, b.n]]) if (k) { Q.push(k.pt.clone().addScaledVector(nn, 0.03).addScaledVector(k.out, 0.03)); U.push(nn); }
  for (let i = 1; i < n; i++) { s += pts[i].distanceTo(pts[i - 1]); if (i < n - 1) S.push(s); }
  Q.push(mouth.clone().addScaledVector(b.n, 0.21)); S.push(Math.max(P.len, mouth.distanceTo(a.pt))); U.push(b.n); Q.push(Q[Q.length - 1].clone().addScaledVector(caseX, -0.8)); S.push(S[S.length - 1] + 0.8); U.push(b.n);
  if (TAPE.blade) bladeStrip(Q, S, U);
  return TAPE.len = P.len;
}
function bladeStrip(Q, S, U) {                               // a strip 19 mm wide through the points Q, S how far along each is, U the way up there
  const g = TAPE.blade.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, k = Math.min(Q.length, TAPE.N), d = V3(0, 0, 0), e = V3(0, 0, 0), c = V3(0, 0, 0), m = V3(0, 0, 0), prev = V3(0, 0, 0);
  for (let i = 0; i < TAPE.N; i++) { const j = Math.min(i, k - 1);
    d.set(0, 0, 0); if (j > 0) d.add(e.copy(Q[j]).sub(Q[j - 1]).normalize()); if (j < k - 1) d.add(e.copy(Q[j + 1]).sub(Q[j]).normalize()); d.normalize();
    c.crossVectors(d, U[j]); if (c.lengthSq() < 0.01) c.copy(prev); c.normalize(); if (i && c.dot(prev) < 0) c.negate(); prev.copy(c);
    m.crossVectors(c, d).normalize(); if (m.dot(U[j]) < 0) m.negate();
    pos.setXYZ(2 * i, Q[j].x - c.x * 0.95, Q[j].y - c.y * 0.95, Q[j].z - c.z * 0.95); pos.setXYZ(2 * i + 1, Q[j].x + c.x * 0.95, Q[j].y + c.y * 0.95, Q[j].z + c.z * 0.95);
    nor.setXYZ(2 * i, m.x, m.y, m.z); nor.setXYZ(2 * i + 1, m.x, m.y, m.z); uv.setXY(2 * i, S[j], -0.95); uv.setXY(2 * i + 1, S[j], 0.95); }
  pos.needsUpdate = nor.needsUpdate = uv.needsUpdate = true; TAPE.blade.visible = true;
}

/* The points: where the measure starts, where it ends, and the place the next click would catch. Drawn over everything, a few pixels across wherever the view is. */
const dotGeo = new THREE.SphereGeometry(1, 14, 10);
for (const [c, o] of [[0xff6a4d, 1], [0xff6a4d, 1], [0xffffff, 0.85]]) { const d = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: o })); d.renderOrder = 21; d.visible = false; d.frustumCulled = false; scene.add(d); TAPE.dots.push(d); }
function dot(i, at) {
  const d = TAPE.dots[i]; if (!at) { d.visible = false; return; } d.visible = true; d.position.copy(at);
  d.scale.setScalar(Math.max(0.02, camera.position.distanceTo(at) * Math.tan(camera.fov * Math.PI / 360) * 2 / window.innerHeight * (i === 2 ? 5 : 6.5)));
}
