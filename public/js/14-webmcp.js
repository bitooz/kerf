// Kerf · The bench offered to an AI agent in the browser, through WebMCP: it reads the plan and the parts, picks a tool, marks a line, saws, and checks.
'use strict';
/* Only where the browser has WebMCP (document.modelContext, or navigator.modelContext as it was first called); anywhere else KMCP is null and this file and the two
   after it (14b, 14c) do nothing at all.
   The agent plays the same game a player does. Its marks and cuts are made by the pointer and the keys: the view is turned to look at the part, the pointer is
   brought over the spot, the arrow keys set the reading to the half millimetre, and the pencil is dragged along the square or the saw stroked up and down until
   the part comes apart. So whatever the game says to a player, what the tool will do or why it will not, is what the agent is told, in the game's own words.
   Places on the bench are in cm: x from the bench's left to its right, y up from its top, z from its back to its front (the player stands at the front).
   Lengths along a part lying down are measured from its left end: the end on the left as the bench is seen from the front (for a part lying front to back, its
   front end). One action at a time; the tab has to be in front, since the game only moves while it is drawn. */
const KMCP = (() => { try { const m = document.modelContext || navigator.modelContext; return m && typeof m.registerTool === 'function' ? { mc: m } : null; } catch (e) { return null; } })();
if (KMCP) {
const OLD = !document.modelContext;                          // the first form of the API wanted MCP's own reply: { content: [{ type: 'text', text }] }
const AG = { busy: false, said: [] };
new MutationObserver(() => { if (el.toast.textContent) AG.said.push(el.toast.textContent); }).observe(el.toast, { childList: true, characterData: true, subtree: true });   // every toast, even the same words twice
const r2 = v => Math.round(v * 100) / 100, cmOf = v => r2(v) + ' cm';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frame = () => new Promise(r => { let done = false; const f = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 120); });
const frames = async n => { for (let i = 0; i < n; i++) await frame(); };
const SHEETS = ['report', 'timber', 'chest', 'save', 'gallery'];
const sheetOpen = () => SHEETS.find(id => !$(id).hidden) || null;
function backToBench() { for (const id of SHEETS) if (!$(id).hidden && (id !== 'gallery' || SB.on)) $(id).hidden = true; canvas.focus(); }   // as "Back to the bench" does
class No extends Error {}                                    // the game, or the state of the bench, says no: told to the agent as it is, not as a fault
const no = text => { throw new No(text); };
const saidSince = n => AG.said.slice(n).join(' ');

/* ---------- the pointer and the keys, as the canvas and the window hear them from a mouse */
const PT = { x: 0, y: 0, down: false };
function ptr(type, x, y, shift) {
  if (type === 'pointerdown') PT.down = true; if (type === 'pointerup') PT.down = false; PT.x = x; PT.y = y;
  canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, button: type === 'pointermove' ? -1 : 0, buttons: PT.down ? 1 : 0, shiftKey: !!shift, pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true, cancelable: true, composed: true }));
}
const CODES = { '[': 'BracketLeft', ']': 'BracketRight', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight', arrowup: 'ArrowUp', arrowdown: 'ArrowDown', escape: 'Escape', pageup: 'PageUp', pagedown: 'PageDown', delete: 'Delete' };
function key(k, shift) {
  const code = CODES[k] || (/^[a-z]$/.test(k) ? 'Key' + k.toUpperCase() : k), kk = k.length > 1 ? code : shift && /^[a-z]$/.test(k) ? k.toUpperCase() : k;      /* a named key (ArrowLeft, PageUp, Escape, Delete) is its code; [ ] and letters are themselves */
  for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key: kk, code, shiftKey: !!shift, bubbles: true, cancelable: true }));
}
async function glide(x0, y0, x1, y1, n) { for (let i = 1; i <= n; i++) { ptr('pointermove', x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); await frame(); } }
async function click(x, y, shift) { ptr('pointermove', x, y, shift); ptr('pointerdown', x, y, shift); await frame(); ptr('pointerup', x, y, shift); await frames(2); }

/* ---------- a part as the agent is told it */
function partOf(id) {
  const p = SB.pieces.find(q => q.id === Number(id)); if (!p || p.gone) no('There is no part ' + id + ' on the bench. kerf_read_bench lists the parts there are, and a part sawn in two leaves two new ones with new numbers.'); return p;
}
const upIn = p => V3(0, 1, 0).applyQuaternion(p.mesh.quaternion.clone().invert());
function lies(p) {
  const u = upIn(p); if (p.float) return 'held up in the air';
  if (Math.abs(u.x) > 0.978) return 'standing on its end';
  if (p.st.kind !== 'box') return Math.abs(u.x) > 0.21 ? 'leaning' : 'lying on its side';
  return Math.abs(u.y) > 0.978 ? 'flat on a wide face' : Math.abs(u.z) > 0.978 ? 'on its edge' : 'tilted';
}
function ends(p) {                                           // which of its ends is on the left from the front of the bench: -1 its own -x, 1 its own +x. right: the screen's right, along the part; near: toward the player, across it
  const d = V3(1, 0, 0).applyQuaternion(p.mesh.quaternion); d.y = 0; const flat = d.length() > 0.2;
  const s = !flat ? -1 : Math.abs(d.x) >= Math.abs(d.z) * 0.999 ? (d.x > 0 ? -1 : 1) : (d.z > 0 ? 1 : -1);
  const right = flat ? d.normalize().multiplyScalar(-s) : V3(1, 0, 0); return { s, right, near: V3(-right.z, 0, right.x) };
}
const fromLeft = (p, x) => ends(p).s < 0 ? x + p.hx : p.hx - x;   // a place along the part, in its own frame, as cm from its left end
const toLocal = (p, cm) => ends(p).s < 0 ? cm - p.hx : p.hx - cm;
function across(p, ax) {                                     // how a place across the part on its own axis ax (1 or 2) is measured: from its bottom if that axis stands up, else from its front edge. { up, sg: which way along ax that is, h }
  const D = V3(0, 0, 0).setComponent(ax, 1).applyQuaternion(p.mesh.quaternion), h = [p.hx, p.hy, p.hz][ax];
  if (Math.abs(D.y) > 0.7) return { up: true, sg: D.y > 0 ? 1 : -1, h }; return { up: false, sg: D.dot(ends(p).near) > 0 ? 1 : -1, h };
}
const fromSide = (p, ax, v) => { const a = across(p, ax); return a.up ? (a.sg > 0 ? v + a.h : a.h - v) : (a.sg > 0 ? a.h - v : v + a.h); };      // cm from the bottom, or from the front edge
const toSide = (p, ax, cm) => { const a = across(p, ax); return a.up ? a.sg * (cm - a.h) : a.sg * (a.h - cm); };
const NAMES = [['+y', 'top'], ['-y', 'bottom'], ['+z', 'front'], ['-z', 'back'], ['+x', 'right'], ['-x', 'left']];
function way(v) { const a = [v.x, v.y, v.z].map(Math.abs), i = a.indexOf(Math.max(...a)); if (a[i] < 0.999) return '[' + [v.x, v.y, v.z].map(r2).join(', ') + ']'; return ((i === 0 ? v.x : i === 1 ? v.y : v.z) > 0 ? '+' : '-') + 'xyz'[i]; }
const faceName = v => { const w = way(v), n = NAMES.find(x => x[0] === w); return n ? n[1] : w; };
function stockName(st) { return st.name || (st.kind === 'box' ? 'Board ' + r2(st.t * 10) + ' × ' + r2(st.w * 10) : 'Dowel Ø' + r2(st.r * 20)); }
const box3 = b => ({ min: [b.min.x, b.min.y, b.min.z].map(r2), max: [b.max.x, b.max.y, b.max.z].map(r2) });
function poseOf(p) {                                         // where the part's middle is, and which way its length, width and thickness run: its own frame, as it came off the rack
  const q = p.mesh.quaternion, r4 = v => Math.round(v * 1e4) / 1e4, d = i => V3(0, 0, 0).setComponent(i, 1).applyQuaternion(q).toArray().map(r4);
  return { centre_cm: p.mesh.position.toArray().map(v => Math.round(v * 1000) / 1000), length_dir: d(0), width_dir: d(2), thickness_dir: d(1) };
}
function partInfo(p) {
  const box = p.st.kind === 'box', g = groupOf(p), q = p.mesh.quaternion, o = { part: p.id, what: SPECIES[p.sp].name + ' ' + stockName(p.st).toLowerCase(), length_cm: r2(p.L) };
  if (box) { o.width_mm = r2(p.st.w * 10); o.thickness_mm = r2(p.st.t * 10); } else o.diameter_mm = r2(p.st.r * 20);
  o.lies = lies(p); o.box_cm = box3(p.box);
  o.runs = { length: way(V3(1, 0, 0).applyQuaternion(q)) }; if (box) { o.runs.width = way(V3(0, 0, 1).applyQuaternion(q)); o.runs.thickness = way(V3(0, 1, 0).applyQuaternion(q)); }
  o.pose = poseOf(p);
  if (p.skL || p.skR) o.ends_angled_deg = [p.skL, p.skR].map(a => r2(a * 180 / Math.PI));
  const lines = [];
  for (const m of p.marks) {
    if (m.kind === 1) { lines.push({ crows_foot_at_cm: r2(fromLeft(p, m.x)) }); continue; }
    if (!m.along) { const l = { across_at_cm: r2(fromLeft(p, m.x)) }; if (m.t) l.angle_deg = r2(m.t * 180 / Math.PI); if (atEnd(p, m)) l.sawn = true; lines.push(l); }
    else { const ax = m.a === 1 ? 1 : 2, a = across(p, ax), l = {}; l[a.up ? 'along_at_mm_from_bottom' : 'along_at_mm_from_front'] = r2(fromSide(p, ax, m.z) * 10); if (atEnd(p, m)) l.sawn = true; lines.push(l); }
  }
  if (lines.length) o.lines = lines;
  if (p.holes.length) o.holes = p.holes.filter(h => h.depth > 0.01).map(h => { const n = V3(0, 0, 0).copy(AXV[h.ax]).multiplyScalar(h.sg).applyQuaternion(q), w = p.mesh.localToWorld(V3(h.p[0], h.p[1], h.p[2]));
    return { diameter_mm: r2(h.d * 10), depth_mm: r2(h.depth * 10), through: !!h.through, opens_on: faceName(n), centre_cm: [w.x, w.y, w.z].map(r2) }; });
  if (p.nails.length) o.nails = p.nails.length; if (p.cuts.length) o.shaped_cuts = p.cuts.length; if (Object.keys(p.art).length) o.painted_or_carved = true;
  if (p.fin && p.fin !== 'bare') o.finish = p.fin; o.rough = r2(p.rough);
  if (g.length > 1) o.joined_with = g.filter(r => r !== p).map(r => r.id); if (SB.sel === p) o.selected = true;
  return o;
}
function planInfo() {
  const pl = SB.plan; if (!pl) return null; const rows = cutList(pl), m = matchParts(rows), G = SB.ghost ? SB.ghost.position : V3(0, 0, 0);
  const model = pl.parts.map(q => { const st = STOCKBY[q.s], h = st.kind === 'box' ? V3(q.L / 2, st.t / 2, st.w / 2) : V3(q.L / 2, st.r, st.r), Q = orient(q.o), e = [0, 1, 2].map(i => { const v = V3(0, 0, 0).setComponent(i, 1).applyQuaternion(Q); return v; });
    const ext = [0, 1, 2].map(j => Math.abs(e[0].getComponent(j)) * h.x + Math.abs(e[1].getComponent(j)) * h.y + Math.abs(e[2].getComponent(j)) * h.z), c = [q.pos[0] + G.x, q.pos[1] + G.y, q.pos[2] + G.z];
    return { stock: st.name, length_cm: q.L, length_runs: way(e[0]), box_cm: { min: c.map((v, j) => r2(v - ext[j])), max: c.map((v, j) => r2(v + ext[j])) } }; });
  return { name: pl.name, note: pl.note, cut_list: rows.map((r, i) => ({ count: r.n, stock: r.st.name, stock_id: r.st.id, length_cm: r.L, ends: r.mit ? 'mitred at 45°' : 'square', made: m[i].filter(x => x[0] <= 0.3).length })),
    model: 'The see-through plan model stands on the bench' + (SB.ghostOn ? '' : ' (hidden now)') + '; it is not solid, so parts can be built right inside it. Its parts, where they stand:', model_parts: model };
}
function where() {
  if (!SB.on) return !$('start').hidden ? 'the start screen' : !$('gallery').hidden ? 'the plans' : 'the stool lesson';
  const s = sheetOpen(); return 'the workshop' + (s ? ', with ' + { report: 'the report', timber: 'the timber rack', chest: 'the tool chest', save: 'the keep and share sheet', gallery: 'the plans' }[s] + ' open over it' : '');
}
function benchInfo() {
  const t = tool(), o = { screen: where() };
  if (SB.on) {
    o.plan = planInfo() || 'free build: no plan';
    o.bench = 'x from left to right, y up from the bench top, z from back to front, in cm. The bench top is x ' + -BENCH[0] + ' to ' + BENCH[0] + ', z ' + -BENCH[1] + ' to ' + BENCH[1] + '.';
    o.in_hand = { tool: t.id, name: t.name, does: t.card || undefined };
    if (t.kind === 'saw') { o.in_hand.angle_deg = SAW_ANGLES[SB.ang]; o.in_hand.line = SB.line || 'the line it is brought to'; }
    if (t.kind === 'mark' && !t.along) o.in_hand.angle_deg = SAW_ANGLES[SB.mang];
    if (SB.cut) o.in_hand.in_a_cut = { part: SB.cut.p.id, depth_mm: r2(SB.cut.depth * 10), of_mm: r2((SB.cut.down ? SB.cut.stop : SB.cut.he * 2) * 10) };
    const gs = new Map(); for (const p of SB.pieces) { if (!gs.has(p.grp)) gs.set(p.grp, []); gs.get(p.grp).push(p.id); }
    o.pieces = [...gs.values()].filter(ids => ids.length > 1).map(ids => ({ parts: ids, joined: true }));
    o.parts = SB.pieces.filter(p => !p.gone).map(partInfo);
  }
  if (toastT > 0 && el.toast.textContent) o.last_said = el.toast.textContent;
  return o;
}

/* ---------- getting ready to act */
async function readyToWork() {
  if (document.hidden) no('The Kerf tab is in the background, and the game only moves while it is in front. Bring the tab to the front, then try again.');
  if (!SB.on) no('The workshop is not open (the screen is ' + where() + '). Call kerf_open_workshop first.');
  backToBench();
  for (let i = 0; i < 300 && !MODEL.ready && !MODEL.failed; i++) await sleep(100);      // the tools' models come a moment after the page
}
async function inHand(a, ok, need) {                         // the tool for this action: a.tool, if given, is taken from the chest first, as kerf_pick_tool does
  if (a.tool && a.tool !== SB.tool) { const t = TB[a.tool]; if (!t) no('There is no tool "' + a.tool + '".'); if (SB.cut) no('The saw is still in a cut in part ' + SB.cut.p.id + '. Saw it through first (kerf_saw).'); setTool(t.id); await frame(); }
  const t = tool(); if (!ok(t)) no('The ' + t.name.toLowerCase() + ' is in hand. ' + need); return t;
}
function lyingDown(p) {
  const l = lies(p); if (l === 'standing on its end' || l === 'leaning' || l === 'held up in the air') no('Part ' + p.id + ' is ' + l + '. Marking and sawing are done on a part lying down on the bench. Lay it down first (kerf_turn_part, kerf_nudge_part with let_go).');
}
function topFace(p) {                                        // of the part lying down: the axis that looks up (1 or 2), which way, and the axis across that face
  const u = upIn(p); if (p.st.kind !== 'box') return { f: 1, fs: 1, lat: 2, up: u };
  const f = Math.abs(u.y) >= Math.abs(u.z) ? 1 : 2; return { f, fs: Math.sign(u.getComponent(f)) || 1, lat: 3 - f, up: u };
}
function onTop(p, x, lat, tf, abs) {                         // a point on the part's top, x along it, lat across the top face from -1 to 1 of its half width (abs: in cm): in the world
  if (p.st.kind !== 'box') { const u = tf.up.clone(); u.x = 0; u.normalize(); const side = V3(0, -u.z, u.y); return p.mesh.localToWorld(V3(x, 0, 0).addScaledVector(u, p.hy * 0.999).addScaledVector(side, abs ? lat : lat * p.hy * 0.7)); }
  const h = [p.hx, p.hy, p.hz], v = V3(x, 0, 0); v.setComponent(tf.f, tf.fs * h[tf.f] * 0.999); v.setComponent(tf.lat, abs ? lat : lat * h[tf.lat]); return p.mesh.localToWorld(v);
}
function screenOf(w) { const v = w.clone().project(camera); return [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight]; }
async function settleCam() { const last = V3(0, 0, 0); for (let i = 0; i < 90; i++) { await frame(); if (i > 3 && camera.position.distanceTo(last) < 0.01) break; last.copy(camera.position); } await frames(2); }
async function lookDown(p, x, pol, dmin) {                   /* dmin: far enough back to see this much of it (a line along the whole part) */                         // the view turned to look down on the part at x, its length across the screen, its left end on the left
  const { right } = ends(p), c = onTop(p, x, 0, topFace(p)), wide = p.st.kind === 'box' ? Math.max(p.st.w, p.st.t) : p.st.r * 2;
  cam.t.copy(c); cam.pan.set(0, 0, 0); cam.uaz = cam.upol = 0; cam.az = Math.atan2(-right.z, right.x); cam.pol = pol; cam.d = clamp(Math.max(wide * 2.6, dmin || 0), 28, 150); cam.zoom = 1; cam.fast = 3; await settleCam();
}
async function pointAt(p, w) {                               // the pointer brought over a point of the part: it has to land on that part, as the player's would
  SB.fine = S.fine = null; const [x, y] = screenOf(w);      /* a reading set with the arrows before is let go, as moving the pointer away lets it go */
  if (x < 4 || y < 4 || x > window.innerWidth - 4 || y > window.innerHeight - 4) no('That spot on part ' + p.id + ' is outside the view. Make the browser window larger, then try again.');
  ptr('pointermove', x + 6, y + 4); await frame(); ptr('pointermove', x, y); await frames(3);
  const pk = sbPick(), q = pk && pk.object.userData.p; if (q !== p) no(q ? 'Part ' + q.id + ' lies over that spot on part ' + p.id + '. Move it off first (kerf_move_part), or undo.' : 'The pointer does not land on part ' + p.id + ' there.');
  return [x, y];
}
async function setAngle(deg, read) {                         // [ and ] until the tool is set at that angle
  const i = SAW_ANGLES.indexOf(deg); if (i < 0) no('The angle has to be one of ' + SAW_ANGLES.join(', ') + ' degrees.');
  for (let n = 0; n < 12 && read() !== i; n++) key(read() < i ? ']' : '['); await frame(); if (read() !== i) no('The angle could not be set to ' + deg + '°.');
}
async function fineTo(x) {                                   // the arrow keys, half a millimetre a press, from where the pointer reads to x
  if (SB.hx == null) no(tipNow() || 'The tool does not read a place here.');
  const n = Math.round((x - (SB.fine != null ? SB.fine : SB.hx)) / 0.05); if (Math.abs(n) > 400) no('The pointer is too far from that place to set it with the arrow keys.');
  for (let i = 0; i < Math.abs(n); i++) key(n > 0 ? 'arrowright' : 'arrowleft'); await frames(2);
}
const tipNow = () => el.tip.hidden ? '' : el.tip.textContent;

/* ---------- marking: a line across, at a distance from the left end; or along, at a distance from the front edge (or the bottom, on a board on its edge) */
async function markLine(a) {
  await readyToWork(); const t = await inHand(a, t => t.kind === 'mark' && !t.along, 'A line is drawn with the pencil or the shirabiki: give tool "pencil" or "shirabiki".');
  const p = partOf(a.part); lyingDown(p); const along = a.way === 'along', tf = topFace(p), wl = [p.hx, p.hy, p.hz][tf.lat] * 2;
  let x = 0, z = 0, cm = 0;
  if (!along) { cm = Number(a.at_cm); if (!(cm > 0 && cm < p.L)) no('Part ' + p.id + ' is ' + cmOf(p.L) + ' long. Give at_cm between 0 and ' + r2(p.L) + '.'); x = toLocal(p, cm); }
  else { cm = Number(a.at_mm) / 10; if (!(cm > 0 && cm < wl)) no('The face that is up on part ' + p.id + ' is ' + r2(wl * 10) + ' mm across. Give at_mm between 0 and ' + r2(wl * 10) + '.'); z = toSide(p, tf.lat, cm); }
  await setAngle(along || a.angle_deg == null ? 0 : Number(a.angle_deg), () => SB.mang); if (SB.mflip !== along) key('c');      // C: the other way, here along the part
  await lookDown(p, x, 0.3, along ? p.L * 1.15 : 0);
  let s0, e0;
  if (!along) { const ea = onTop(p, x, -0.97, tf), eb = onTop(p, x, 0.97, tf), A = screenOf(ea), B = screenOf(eb); [s0, e0] = A[1] < B[1] ? [ea, eb] : [eb, ea]; }      // from the far edge to the near one
  else { const L0 = toLocal(p, 0.15), L1 = toLocal(p, p.L - 0.15); s0 = onTop(p, L0, z, tf, true); e0 = onTop(p, L1 + (L1 - L0) * 0.06, z, tf, true); }      // from the left end to past the right one
  const [sx, sy] = await pointAt(p, s0); if (SB.lineNow !== (along ? 'along' : 'across')) no('From here the pencil would draw ' + SB.lineNow + ' the part. ' + tipNow());
  await fineTo(along ? z : x); const hint = tipNow(), n0 = p.marks.length, said = AG.said.length, [ex, ey] = screenOf(e0);
  ptr('pointerdown', sx, sy); try { await frame(); const k = along ? 1 : 1.12; await glide(sx, sy, sx + (ex - sx) * k, sy + (ey - sy) * k, along ? 24 : 14); } finally { ptr('pointerup', PT.x, PT.y); }
  await frames(2); const words = saidSince(said), m = p.marks.length > n0 ? p.marks[p.marks.length - 1] : null;
  if (!m) no(words || hint || 'No line was drawn.');
  const what = t.id === 'pencil' ? 'pencil' : 'knife', side = across(p, tf.lat).up ? 'bottom' : 'front edge';
  const said1 = !m.along ? 'across part ' + p.id + ' at ' + r2(fromLeft(p, m.x)) + ' cm from its left end (' + r2(p.L - fromLeft(p, m.x)) + ' cm from its right end)' + (m.t ? ', at ' + r2(m.t * 180 / Math.PI) + '°' : '')
    : 'along part ' + p.id + ' at ' + r2(fromSide(p, m.a === 1 ? 1 : 2, m.z) * 10) + ' mm from its ' + side + ' (' + r2((wl - fromSide(p, m.a === 1 ? 1 : 2, m.z)) * 10) + ' mm from the other)';
  return 'Drew a ' + what + ' line ' + said1 + '.' + (hint ? '\nThe game said, before the ' + what + ' went down: ' + hint : '') + (words ? '\nThe game said: ' + words : '');
}

/* ---------- sawing: across the grain at a distance from the left end, or along it (a rip) at a distance from the front edge */
async function saw(a, signal) {
  await readyToWork(); const t = await inHand(a, t => t.kind === 'saw', 'Give tool "panel" (hand saw), "ryoba", "dozuki" or "frame" to saw.');
  let c = SB.cut, words0 = AG.said.length, how = '', hint = '';
  if (c && c.p.id !== Number(a.part)) no('The saw is still in a cut in part ' + c.p.id + '. Saw that one through first (kerf_saw on part ' + c.p.id + ').');
  const p = partOf(a.part), was = SB.pieces.map(q => q.id), along = a.way === 'along', E = ends(p), R = along ? E.near : E.right, O = p.mesh.position.clone(), tf = topFace(p), wl = [p.hx, p.hy, p.hz][tf.lat] * 2;
  if (!c) {
    lyingDown(p); const cm = along ? Number(a.at_mm) / 10 : Number(a.at_cm);
    if (!along && !(cm > 0 && cm < p.L)) no('Part ' + p.id + ' is ' + cmOf(p.L) + ' long. Give at_cm between 0 and ' + r2(p.L) + '.');
    if (along && !(cm > 0 && cm < wl)) no('The face that is up on part ' + p.id + ' is ' + r2(wl * 10) + ' mm across. Give at_mm between 0 and ' + r2(wl * 10) + '.');
    if (!along) await setAngle(a.angle_deg == null ? 0 : Number(a.angle_deg), () => SB.ang);
    const back = along ? a.waste === 'back' : a.waste === 'left', waste = along ? (back ? 'back' : 'front') : (back ? 'left' : 'right');
    let x = 0, z = 0, ws;
    if (!along) { x = toLocal(p, cm); ws = (back ? -1 : 1) * -E.s; await lookDown(p, x, 0.55); }
    else { const s = across(p, tf.lat); z = toSide(p, tf.lat, cm); ws = back ? -s.sg : s.sg; await lookDown(p, 0, 0.55); }      /* s.sg: which way along its own axis the front is */
    const off = Math.min(0.1, t.kerf / 2), [px, py] = await pointAt(p, along ? onTop(p, 0, clamp(z + ws * off, -wl / 2 + 0.02, wl / 2 - 0.02), tf, true) : onTop(p, clamp(x + ws * off, -p.hx + 0.02, p.hx - 0.02), 0, tf));   /* a millimetre to the waste side of the place, and on the wood */
    for (let i = 0; i < 4 && (along ? SB.line !== 'along' : SB.line === 'along'); i++) { key('c'); await frames(2); }      /* C: the saw takes the line along the grain, or the one it is brought to. Pressed with the pointer over the part, a frame apart: which it gives depends on the way it reads the part there */
    const at = along ? z : x, line = p.marks.find(m => !m.kind && (along ? m.along && (m.a || 2) === tf.lat && Math.abs(m.z - z) < 0.051 : !m.along && Math.abs(m.x - x) < 0.051));
    if (line && CATCH.on && CATCH.m === line) how = 'on your line, the kerf on its ' + waste + ' side';
    else { await fineTo(at + ws * t.kerf / 2); how = 'with no line there (set with the arrow keys), the kerf on the ' + waste + ' side of the place'; }
    if (SB.lineNow !== (along ? 'along' : 'across')) no('From here the saw would cut ' + SB.lineNow + ' the grain. ' + tipNow());
    hint = tipNow(); ptr('pointerdown', px, py); ptr('pointerup', px, py); await frames(2); c = SB.cut;
    if (!c) no(saidSince(words0) || hint || 'The saw did not go in.');
    if (!c.flush) { const lo0 = along ? fromSide(p, tf.lat, c.lx - c.k / 2) : fromLeft(p, c.lx - c.k / 2), hi0 = along ? fromSide(p, tf.lat, c.lx + c.k / 2) : fromLeft(p, c.lx + c.k / 2), lo = r2(Math.min(lo0, hi0)), hi = r2(Math.max(lo0, hi0)), u = along ? ' mm from the ' + (across(p, tf.lat).up ? 'bottom' : 'front edge') : ' cm from the left end', k = along ? 10 : 1;
      how += '; the blade went in from ' + r2(lo * k) + ' to ' + r2(hi * k) + u + (Math.abs((along === back ? lo : hi) - cm) > 0.03 ? ', not at ' + r2(cm * k) + u.split(' from')[0] + ': the game would not put it there' : ''); }
  } else how = 'carrying on with the cut already started';
  if (document.hidden) no('The Kerf tab went to the background.');
  // the strokes: the button held and the pointer up and down, about 600 pixels a second, until the part comes apart
  const T0 = performance.now(), cx = PT.x || window.innerWidth / 2, cy = PT.y || window.innerHeight / 2; let y = cy, dir = -1, strokes = 0;
  ptr('pointermove', cx, cy); await frame(); ptr('pointerdown', cx, cy);
  try { while (SB.cut && performance.now() - T0 < 120000 && !(signal && signal.aborted) && !document.hidden) { if (!S.down) ptr('pointerdown', cx, y); /* let go by a real mouse moving over the bench: pressed again */ y += dir * 10; if (Math.abs(y - cy) >= 110) { dir = -dir; strokes++; } ptr('pointermove', cx, y); await frame(); } }
  finally { ptr('pointerup', PT.x, PT.y); }
  await frames(3); const words = saidSince(words0);
  if (SB.cut) { const k = SB.cut; return 'Not through yet: ' + r2(k.depth * 10) + ' of ' + r2((k.down ? k.stop : k.he * 2) * 10) + ' mm after ' + strokes + ' strokes' + (signal && signal.aborted ? ' (stopped)' : '') + '. Call kerf_saw again on part ' + k.p.id + ' to carry on.' + (words ? '\nThe game said: ' + words : ''); }
  const made = SB.pieces.filter(q => !was.includes(q.id)).sort((u, v) => u.mesh.position.clone().sub(O).dot(R) - v.mesh.position.clone().sub(O).dot(R)), sides = along ? ['back', 'front'] : ['left', 'right'];
  const size = q => along ? r2(Math.min(q.st.w, q.st.t) === q.st.t ? q.st.w * 10 : q.st.t * 10) + ' mm wide' : cmOf(q.L);
  return 'Sawn through in ' + strokes + ' strokes, ' + how + '.' + (hint ? '\nBefore the saw went in, the game said: ' + hint : '') + (words ? '\nAs it came apart, the game said: ' + words : '') +
    '\nPart ' + p.id + ' is now ' + (made.length === 2 ? 'part ' + made[0].id + ' at the ' + sides[0] + ', ' + size(made[0]) + ', and part ' + made[1].id + ' at the ' + sides[1] + ', ' + size(made[1]) : made.length ? made.map(q => 'part ' + q.id).join(', ') : 'still one part') + '.';
}

/* ---------- the tools the agent is given */
const json = o => JSON.stringify(o, null, 1);
const PARTP = { type: 'integer', description: 'The part id, from kerf_read_bench.' }, TOOLP = d => ({ type: 'string', enum: TOOLS.map(t => t.id), description: 'Optional: the tool to take in hand first (as kerf_pick_tool). ' + d });
const TOOLDEFS = [
  { name: 'kerf_read_bench', readOnly: true,
    description: 'Reads the Kerf woodworking bench: which screen is open, the plan (its cut list with how many of each part are made, and where each part of its see-through model stands), the tool in hand, the joined pieces, and every part with its id, species, stock, length in cm, width and thickness in mm, how it lies, its box on the bench (box_cm: min and max corners [x, y, z]; x runs left to right, y up from the bench top, z back to front, in cm), which way its length, width and thickness run, its pencil lines (across: cm from its left end, the end on the left as the bench is seen from the front; along: mm from its front edge, or from its bottom), its holes, nails, finish and roughness. Call it first, and again after a cut, since a part sawn in two becomes two parts with new ids.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => json(benchInfo()) },
  { name: 'kerf_open_workshop',
    description: 'Opens the workshop with a plan, or an empty bench for free build, as choosing a card among the plans does. A plan brings its cut list and a see-through model; parts already on the bench stay. Plans: ' + PLANS.map(p => p.id + ' (' + p.name + ', ' + p.parts.length + ' parts)').join(', ') + '.',
    inputSchema: { type: 'object', properties: { plan: { type: 'string', enum: ['free'].concat(PLANS.map(p => p.id)), description: 'A plan id, or "free" for an empty bench with no plan.' } }, required: ['plan'] },
    run: async a => { const id = a.plan === 'free' ? null : a.plan; if (id && !PLANS.some(p => p.id === id)) no('There is no plan "' + a.plan + '".'); openWorkshop(id); await frames(2); return 'The workshop is open' + (id ? ' with the plan for the ' + SB.plan.name.toLowerCase() + '.' : ', free build.') + '\n' + json({ plan: planInfo(), parts: SB.pieces.map(partInfo) }); } },
  { name: 'kerf_take_timber',
    description: 'Pulls a 120 cm length of timber from the rack onto the bench, as clicking a size on the timber rack does, and puts the Hand back in hand. Stock: ' + STOCK.map(s => s.id + ' (' + s.name + ')').join(', ') + '. Board sizes are thickness × width in mm. It lands flat, where there is room near the middle of the view.',
    inputSchema: { type: 'object', properties: { stock: { type: 'string', enum: STOCK.map(s => s.id) }, species: { type: 'string', enum: Object.keys(SPECIES), description: 'pine is soft and quick to saw; oak hard and slow; walnut dense and dark. Default pine.' } }, required: ['stock'] },
    run: async a => { await readyToWork(); if (SB.cut) no('The saw is still in a cut. Saw it through first.'); const st = STOCKBY[a.stock]; if (!st) no('There is no stock "' + a.stock + '".');
      const sp = SPECIES[a.species] ? a.species : 'pine'; if (sp !== SB.sp) { SB.sp = sp; fillTimber(); }      /* the rack shows that species after, as its own button leaves it */
      const p = spawn(st, STOCK_LEN); thunk(); setTool('hand'); canvas.focus(); for (let i = 0; i < 40 && p.mesh.position.y > 100; i++) await frame(); await frames(3);
      return 'Part ' + p.id + ' is on the bench. The Hand is in hand.\n' + json(partInfo(p)); } },
  { name: 'kerf_pick_tool',
    description: 'Takes a tool in hand from the tool chest, and says what it does and how a player uses it. Saws: "panel" (Western hand saw, cuts on the push, 2 mm kerf), "ryoba" (Japanese, on the pull, 1 mm), "dozuki" (fine backsaw, 0.5 mm, slow), "frame" (Chinese frame saw, 1.5 mm); fret saws for outlines: "coping", "mawashi", "gangsi". Marking: "pencil", "shirabiki" (knife). Drills: "cordless" (6 to 38 mm, fast, overshoots a little), "brace" (10 to 38 mm, slow and exact), "kiri" (3, 6 mm), "wuzuan" (6, 10 mm). Joining: "glue", "mallet", "hammer", "genno", "zhuding" (nails). Shaping: "block" (sanding), "no4", "kanna", "baozi" (planes), "shave", "nankin" (spokeshaves), "rasp", "kiridashi", "mucuo", "drawknife". Chisels: "chisel", "nomi", "zao". Carving and finish: "vtool", "maruto", "kedao", "pyro", "letters", "brush", "flat", "roundb", "liner", "maobi", "hake". "hand" moves parts. Most action tools also take a tool argument and pick it themselves.',
    inputSchema: { type: 'object', properties: { tool: { type: 'string', enum: TOOLS.map(t => t.id) } }, required: ['tool'] },
    run: async a => { await readyToWork(); const t = TB[a.tool]; if (!t) no('There is no tool "' + a.tool + '".'); if (SB.cut) no('The saw is still in a cut in part ' + SB.cut.p.id + '. Saw it through first (kerf_saw).');
      setTool(t.id); await frame(); return 'In hand: ' + t.name + (t.native ? ' ' + t.native : '') + (t.from ? ' (' + t.from + ')' : '') + '. ' + (t.card || '') + (t.kerf ? ' Its kerf is ' + r2(t.kerf * 10) + ' mm.' : '') + (t.bits ? ' Bits: ' + t.bits.map(b => r2(b * 10)).join(', ') + ' mm.' : '') + (t.lens ? ' Lengths: ' + t.lens.map(b => r2(b * 10)).join(', ') + ' mm.' : '') + (t.sizes ? ' Sizes: ' + t.sizes.map(b => r2(b * 10)).join(', ') + ' mm.' : '') + '\nHow a player uses it: ' + t.say; } },
  { name: 'kerf_mark_line',
    description: 'With the pencil or the shirabiki, draws a line on the face that is up of a part lying on the bench. way "across" (the default): square across it, from edge to edge, at at_cm from its left end (the end on the left as the bench is seen from the front), or at an angle (angle_deg, on a board lying on its face). way "along": the length of the part, at at_mm from its front edge (for a board on its edge, from its bottom). Placed to the half millimetre, as the arrow keys do. A saw brought to the line takes it, and a drill set near where lines cross goes to the crossing. Says where the line went, in the game\'s own words, or why it was not drawn.',
    inputSchema: { type: 'object', properties: { part: PARTP, way: { type: 'string', enum: ['across', 'along'] }, at_cm: { type: 'number', description: 'way across: cm from the part\'s left end, to 0.05 cm.' }, at_mm: { type: 'number', description: 'way along: mm from the front edge of the face that is up (or its bottom edge, on a board standing on its edge), to 0.5 mm.' }, angle_deg: { type: 'number', enum: SAW_ANGLES, description: 'way across: 0 for square (the default); otherwise a bevel line at that angle.' }, tool: TOOLP('"pencil" or "shirabiki".') }, required: ['part'] },
    run: markLine },
  { name: 'kerf_saw',
    description: 'With a straight saw, saws right through a part lying on the bench. way "across" (the default): across the grain at at_cm from its left end, square or at angle_deg (a board lying on its face can be sawn at up to 45°: mitres, a sloped end; a second angled cut may not cross an end already slanted, so the point of a gable is cut with kerf_fret_cut). way "along": a rip along the grain at at_mm from its front edge, which makes a board narrower (slow over a long board; a ryoba is quicker). If a pencil line is there the saw takes it, with the kerf (the wood the blade turns to dust) on the waste side, so the other piece keeps the full size up to the line; with no line, it is set there with the arrow keys, the kerf again on the waste side. Then it is stroked until the part falls in two (a few seconds; up to two minutes, and then it says to call again). The game says no to a saw too near an end, a glued part, or one that is tilted. A bevel through the thickness cannot be sawn in Kerf. Returns the new parts.',
    inputSchema: { type: 'object', properties: { part: PARTP, way: { type: 'string', enum: ['across', 'along'] }, at_cm: { type: 'number', description: 'way across: cm from the part\'s left end. To saw on a pencil line, give where the line is (kerf_read_bench lists them).' }, at_mm: { type: 'number', description: 'way along: mm from the front edge of the face that is up.' }, waste: { type: 'string', enum: ['left', 'right', 'front', 'back'], description: 'Which side of the place is waste and takes the kerf. Across: left or right, default right (the left piece keeps at_cm). Along: front or back, default front (the back piece keeps its width up to the place).' }, angle_deg: { type: 'number', enum: SAW_ANGLES, description: 'way across: the saw\'s angle across a board lying on its face. Default 0, square.' }, tool: TOOLP('"panel", "ryoba", "dozuki" or "frame".') }, required: ['part'] },
    run: saw },
  { name: 'kerf_check_plan', readOnly: true, lock: true,
    description: 'Checks the parts on the bench against the plan\'s cut list, as the "Check against plan" button does, and returns the report: each row of the cut list with the plan\'s length and yours, and a score out of 100. It measures lengths, not how the parts go together. The report stays open on the screen until the next action.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => { if (!SB.on) no('The workshop is not open. Call kerf_open_workshop first.'); if (!SB.plan) no('There is no plan open (free build), so there is nothing to check against. Open one with kerf_open_workshop.'); sbCheck(); await frame();
      const rows = [...$('rrows').children].map(tr => [...tr.children].map(td => td.textContent)); return $('rsub').textContent + '. ' + $('rgrade').textContent + '. ' + $('rnote').textContent + '\n' + json(rows.map(r => ({ check: r[0], plan: r[1], yours: r[2] }))); } },
  { name: 'kerf_undo',
    description: 'Takes back the last thing done to the bench (one cut, one line, one hole, one move, one length of timber pulled), as Cmd+Z does. Up to sixty steps. The bench is set out again, and every part on it comes back with a new number: read them from the reply.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => { await readyToWork(); const said = AG.said.length; await frames(2); await undo(); await frames(2); return (saidSince(said) || 'Done.') + ' The parts have new numbers now.\n' + json({ parts: SB.pieces.map(partInfo) }); } }];

const reply = text => OLD ? { content: [{ type: 'text', text }] } : text;
function register(defs) {
  for (const d of defs) {
    const def = { name: d.name, description: d.description, inputSchema: d.inputSchema, annotations: { readOnlyHint: !!d.readOnly },
      execute: async (input, more) => {
        const a = typeof input === 'string' ? (() => { try { return JSON.parse(input || '{}'); } catch (e) { return {}; } })() : input || {}, signal = more && (more instanceof AbortSignal ? more : more.signal);
        const lock = !d.readOnly || d.lock;      /* a look turns the view, and the report covers the bench: either would throw an action that is aiming */
        if (AG.busy && lock) return reply('Not done: another Kerf action is still going. Wait for it to finish.');
        if (lock) AG.busy = true;
        try { return reply(await d.run(a, signal)); }
        catch (e) { if (e instanceof No) return reply('Not done: ' + e.message); console.error(e); return reply('Not done: something went wrong in the game (' + (e && e.message || e) + ').'); }
        finally { if (lock) AG.busy = false; if (!d.readOnly) try { undoWatch(0, true); } catch (e) {} }      /* the bench as this left it is taken down for undo now, not a quarter second later: an agent's next call may come sooner, and two calls would be one step */
      } };
    try { const r = KMCP.mc.registerTool(def); if (r && typeof r.catch === 'function') r.catch(e => console.warn('Kerf: WebMCP tool ' + d.name + ' was not registered.', e)); }
    catch (e) { console.warn('Kerf: WebMCP tool ' + d.name + ' was not registered.', e); }
  }
}
Object.assign(KMCP, { AG, No, r2, cmOf, sleep, frame, frames, no, saidSince, ptr, PT, key, glide, click, partOf, upIn, lies, ends, way, faceName, box3, poseOf, partInfo, planInfo, benchInfo, readyToWork, inHand, screenOf, settleCam, tipNow, json, PARTP, TOOLP, register });
register(TOOLDEFS);
}
