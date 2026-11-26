// Kerf · The bench offered to an AI agent in the browser, through WebMCP: it reads the plan and the parts, picks a tool, marks a line, saws, and checks.
'use strict';
/* Only where the browser has WebMCP (document.modelContext, or navigator.modelContext as it was first called); anywhere else this file does nothing at all.
   The agent plays the same game a player does. Its marks and cuts are made by the pointer and the keys: the view is turned to look down on the part, the pointer
   is brought over the spot, the arrow keys set the reading to the half millimetre, and the pencil is dragged along the square or the saw stroked up and down until
   the part comes apart. So whatever the game says to a player, what the tool will do or why it will not, is what the agent is told, in the game's own words.
   Lengths along a part are measured from its left end: the end on the left as the bench is seen from the front (for a part lying front to back, its front end).
   One action at a time; the tab has to be in front, since the game only moves while it is drawn. */
{
const MC = (() => { try { const m = document.modelContext || navigator.modelContext; return m && typeof m.registerTool === 'function' ? m : null; } catch (e) { return null; } })();
if (MC) {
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

/* ---------- the pointer and the keys, as the canvas and the window hear them from a mouse */
const PT = { x: 0, y: 0, down: false };
function ptr(type, x, y) {
  if (type === 'pointerdown') PT.down = true; if (type === 'pointerup') PT.down = false; PT.x = x; PT.y = y;
  canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, button: type === 'pointermove' ? -1 : 0, buttons: PT.down ? 1 : 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true, cancelable: true, composed: true }));
}
const CODES = { '[': 'BracketLeft', ']': 'BracketRight', c: 'KeyC', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight' };
function key(k) { const code = CODES[k] || k, kk = code.startsWith('Arrow') ? code : k; for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key: kk, code, bubbles: true, cancelable: true })); }
async function glide(x0, y0, x1, y1, n) { for (let i = 1; i <= n; i++) { ptr('pointermove', x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); await frame(); } }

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
function ends(p) {                                           // which of its ends is on the left from the front of the bench: -1 its own -x, 1 its own +x. right: the screen's right, along the part, from left end to right end
  const d = V3(1, 0, 0).applyQuaternion(p.mesh.quaternion); d.y = 0; const flat = d.length() > 0.2;
  const s = !flat ? -1 : Math.abs(d.x) >= Math.abs(d.z) * 0.999 ? (d.x > 0 ? -1 : 1) : (d.z > 0 ? 1 : -1);
  const right = flat ? d.normalize().multiplyScalar(-s) : V3(1, 0, 0); return { s, right };
}
const fromLeft = (p, x) => ends(p).s < 0 ? x + p.hx : p.hx - x;   // a place along the part, in its own frame, as cm from its left end
const toLocal = (p, cm) => ends(p).s < 0 ? cm - p.hx : p.hx - cm;
function stockName(st) { return st.name || (st.kind === 'box' ? 'Board ' + r2(st.t * 10) + ' × ' + r2(st.w * 10) : 'Dowel Ø' + r2(st.r * 20)); }
function partInfo(p) {
  const box = p.st.kind === 'box', g = groupOf(p), o = { part: p.id, what: SPECIES[p.sp].name + ' ' + stockName(p.st).toLowerCase(), length_cm: r2(p.L) };
  if (box) { o.width_mm = r2(p.st.w * 10); o.thickness_mm = r2(p.st.t * 10); } else o.diameter_mm = r2(p.st.r * 20);
  o.lies = lies(p); if (p.skL || p.skR) o.ends_angled_deg = [p.skL, p.skR].map(a => r2(a * 180 / Math.PI));
  const lines = [];
  for (const m of p.marks) {
    if (m.kind === 1) { lines.push({ crows_foot_at_cm: r2(fromLeft(p, m.x)) }); continue; }
    if (!m.along) { const l = { across_at_cm: r2(fromLeft(p, m.x)) }; if (m.t) l.angle_deg = r2(m.t * 180 / Math.PI); if (atEnd(p, m)) l.sawn = true; lines.push(l); }
    else { const h = m.a === 1 ? p.hy : p.hz; lines.push({ along_at_mm: r2((m.z + h) * 10), from: m.a === 1 ? 'a face' : 'an edge' }); }
  }
  if (lines.length) o.lines = lines; if (p.holes.length) o.holes = p.holes.length; if (p.fin && p.fin !== 'bare') o.finish = p.fin;
  if (g.length > 1) o.joined_with = g.filter(q => q !== p).map(q => q.id); if (SB.sel === p) o.selected = true;
  return o;
}
function planInfo() {
  const pl = SB.plan; if (!pl) return null; const rows = cutList(pl), m = matchParts(rows);
  return { name: pl.name, note: pl.note, cut_list: rows.map((r, i) => ({ count: r.n, stock: r.st.name, stock_id: r.st.id, length_cm: r.L, ends: r.mit ? 'mitred at 45°' : 'square', made: m[i].filter(x => x[0] <= 0.3).length })) };
}
function where() {
  if (!SB.on) return !$('start').hidden ? 'the start screen' : !$('gallery').hidden ? 'the plans' : 'the stool lesson';
  const s = sheetOpen(); return 'the workshop' + (s ? ', with ' + { report: 'the report', timber: 'the timber rack', chest: 'the tool chest', save: 'the keep and share sheet', gallery: 'the plans' }[s] + ' open over it' : '');
}
function benchInfo() {
  const t = tool(), o = { screen: where() };
  if (SB.on) {
    o.plan = planInfo() || 'free build: no plan';
    o.in_hand = { tool: t.id, name: t.name, does: t.card || undefined };
    if (t.kind === 'saw') { o.in_hand.angle_deg = SAW_ANGLES[SB.ang]; o.in_hand.line = SB.line || 'the line it is brought to'; }
    if (t.kind === 'mark' && !t.along) o.in_hand.angle_deg = SAW_ANGLES[SB.mang];
    if (SB.cut) o.in_hand.in_a_cut = { part: SB.cut.p.id, depth_mm: r2(SB.cut.depth * 10), of_mm: r2((SB.cut.down ? SB.cut.stop : SB.cut.he * 2) * 10) };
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
function lyingDown(p) {
  const l = lies(p); if (l === 'standing on its end' || l === 'leaning' || l === 'held up in the air') no('Part ' + p.id + ' is ' + l + '. These tools work on a part lying down on the bench. Lay it down first (the Hand, then T or F; or Undo).');
}
function topFace(p) {                                        // of the part lying down: the axis that looks up (1 or 2), which way, and the axis across that face
  const u = upIn(p); if (p.st.kind !== 'box') return { f: 1, fs: 1, lat: 2, up: u };
  const f = Math.abs(u.y) >= Math.abs(u.z) ? 1 : 2; return { f, fs: Math.sign(u.getComponent(f)) || 1, lat: 3 - f, up: u };
}
function onTop(p, x, lat, tf) {                              // a point on the part's top, x along it, lat across the top face from -1 to 1 of its half width: in the world
  if (p.st.kind !== 'box') { const u = tf.up.clone(); u.x = 0; u.normalize(); const side = V3(0, -u.z, u.y); return p.mesh.localToWorld(V3(x, 0, 0).addScaledVector(u, p.hy * 0.999).addScaledVector(side, lat * p.hy * 0.7)); }
  const h = [p.hx, p.hy, p.hz], v = V3(x, 0, 0); v.setComponent(tf.f, tf.fs * h[tf.f] * 0.999); v.setComponent(tf.lat, lat * h[tf.lat]); return p.mesh.localToWorld(v);
}
function screenOf(w) { const v = w.clone().project(camera); return [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight]; }
async function lookDown(p, x, pol) {                         // the view turned to look down on the part at x, its length across the screen, its left end on the left
  const { right } = ends(p), c = onTop(p, x, 0, topFace(p)), wide = p.st.kind === 'box' ? Math.max(p.st.w, p.st.t) : p.st.r * 2;
  cam.t.copy(c); cam.pan.set(0, 0, 0); cam.uaz = cam.upol = 0; cam.az = Math.atan2(-right.z, right.x); cam.pol = pol; cam.d = clamp(wide * 2.6, 28, 110); cam.zoom = 1; cam.fast = 3;
  const last = V3(0, 0, 0); for (let i = 0; i < 90; i++) { await frame(); if (i > 3 && camera.position.distanceTo(last) < 0.01) break; last.copy(camera.position); }
  await frames(2);
}
async function pointAt(p, w) {                               // the pointer brought over a point of the part: it has to land on that part, as the player's would
  SB.fine = S.fine = null; const [x, y] = screenOf(w);      // a reading set with the arrows before is let go, as moving the pointer away lets it go if (x < 4 || y < 4 || x > window.innerWidth - 4 || y > window.innerHeight - 4) no('That spot on part ' + p.id + ' is outside the view. Make the browser window larger, then try again.');
  ptr('pointermove', x + 6, y + 4); await frame(); ptr('pointermove', x, y); await frames(3);
  const pk = sbPick(), q = pk && pk.object.userData.p; if (q !== p) no(q ? 'Part ' + q.id + ' lies over that spot on part ' + p.id + '. Move it off first (the Hand), or undo.' : 'The pointer does not land on part ' + p.id + ' there.');
  return [x, y];
}
async function setAngle(deg, read, step) {                   // [ and ] until the tool is set at that angle
  const i = SAW_ANGLES.indexOf(deg); if (i < 0) no('The angle has to be one of ' + SAW_ANGLES.join(', ') + ' degrees.');
  for (let n = 0; n < 12 && read() !== i; n++) key(read() < i ? ']' : '['); await frame(); if (read() !== i) no('The angle could not be set to ' + deg + '°.');
}
async function fineTo(x) {                                   // the arrow keys, half a millimetre a press, from where the pointer reads to x
  if (SB.hx == null) no(tipNow() || 'The tool does not read a place here.');
  const n = Math.round((x - (SB.fine != null ? SB.fine : SB.hx)) / 0.05); if (Math.abs(n) > 400) no('The pointer is too far from that place to set it with the arrow keys.');
  for (let i = 0; i < Math.abs(n); i++) key(n > 0 ? 'arrowright' : 'arrowleft'); await frames(2);
}
const tipNow = () => el.tip.hidden ? '' : el.tip.textContent;

/* ---------- the actions */
async function markLineAcross(a) {
  await readyToWork(); const t = tool(); if (t.kind !== 'mark' || t.along) no('The ' + t.name.toLowerCase() + ' is in hand. A line across is drawn with the pencil or the shirabiki: call kerf_pick_tool with "pencil" or "shirabiki" first.');
  const p = partOf(a.part); lyingDown(p); const cm = Number(a.at_cm); if (!(cm > 0 && cm < p.L)) no('Part ' + p.id + ' is ' + cmOf(p.L) + ' long. Give at_cm between 0 and ' + r2(p.L) + '.');
  await setAngle(a.angle_deg == null ? 0 : Number(a.angle_deg), () => SB.mang); if (SB.mflip) key('c');      // the line the way you look, not the other way
  const x = toLocal(p, cm), tf = topFace(p); await lookDown(p, x, 0.3);
  const ea = onTop(p, x, -0.97, tf), eb = onTop(p, x, 0.97, tf), [ax, ay] = screenOf(ea), [bx, by] = screenOf(eb), s0 = ay < by ? ea : eb, [ex, ey] = ay < by ? [bx, by] : [ax, ay];   // from the far edge to the near one
  const [sx, sy] = await pointAt(p, s0); if (SB.lineNow !== 'across') no('From here the pencil would draw along the part. ' + tipNow());
  await fineTo(x); const hint = tipNow(), n0 = p.marks.length, said = AG.said.length;
  ptr('pointerdown', sx, sy); try { await frame(); const dy = ey - sy, dx = ex - sx, k = 1.12; await glide(sx, sy, sx + dx * k, sy + dy * k, 14); } finally { ptr('pointerup', PT.x, PT.y); }
  await frames(2); const words = AG.said.slice(said), m = p.marks.length > n0 ? p.marks[p.marks.length - 1] : null;
  if (!m) no((words.join(' ') || hint || 'No line was drawn.'));
  const at = r2(fromLeft(p, m.x)), span = m.s ? Math.abs(m.s[1] - m.s[0]) / ([p.hx, p.hy, p.hz][tf.lat] * 2) : 1;
  return 'Drew a ' + (t.id === 'pencil' ? 'pencil' : 'knife') + ' line across part ' + p.id + ' at ' + at + ' cm from its left end (' + r2(p.L - at) + ' cm from its right end)' + (m.t ? ', at ' + r2(m.t * 180 / Math.PI) + '°' : '') + ', over ' + Math.round(Math.min(1, span) * 100) + '% of the top face.' +
    (hint ? '\nThe game said, before the ' + (t.id === 'pencil' ? 'pencil' : 'knife') + ' went down: ' + hint : '') + (words.length ? '\nThe game said: ' + words.join(' ') : '');
}
async function saw(a, signal) {
  await readyToWork(); const t = tool(); if (t.kind !== 'saw') no('The ' + t.name.toLowerCase() + ' is in hand. Call kerf_pick_tool with a saw first: "panel" (hand saw), "ryoba", "dozuki" or "frame".');
  let c = SB.cut, words0 = AG.said.length, how = '', hint = '';
  if (c && c.p.id !== Number(a.part)) no('The saw is still in a cut in part ' + c.p.id + '. Saw that one through first (kerf_saw on part ' + c.p.id + ').');
  const p = partOf(a.part), was = SB.pieces.map(q => q.id), R = ends(p).right, O = p.mesh.position.clone();
  if (!c) {
    lyingDown(p); const cm = Number(a.at_cm), waste = a.waste === 'left' ? 'left' : 'right'; if (!(cm > 0 && cm < p.L)) no('Part ' + p.id + ' is ' + cmOf(p.L) + ' long. Give at_cm between 0 and ' + r2(p.L) + '.');
    if (SB.line === 'along') key('c'); await setAngle(a.angle_deg == null ? 0 : Number(a.angle_deg), () => SB.ang);      // across the grain: the line it is brought to, or the way you look
    const x = toLocal(p, cm), ws = (waste === 'right' ? 1 : -1) * -ends(p).s;   // which way along the part's own x the waste is
    await lookDown(p, x, 0.55); const tf = topFace(p), [px, py] = await pointAt(p, onTop(p, clamp(x + ws * Math.min(0.1, t.kerf / 2), -p.hx + 0.02, p.hx - 0.02), 0, tf));      // a millimetre to the waste side of the place, and on the wood
    const line = p.marks.find(m => !m.kind && !m.along && Math.abs(m.x - x) < 0.051);
    if (line && CATCH.on && CATCH.m === line) how = 'on your line at ' + r2(fromLeft(p, line.x)) + ' cm, the kerf on its ' + waste + ' side';
    else { await fineTo(x + ws * t.kerf / 2); how = 'at ' + r2(cm) + ' cm with no line there (set with the arrow keys), the kerf on the ' + waste + ' side of it'; }
    if (SB.lineNow !== 'across') no('From here the saw would cut along the grain. ' + tipNow());
    hint = tipNow(); ptr('pointerdown', px, py); ptr('pointerup', px, py); await frames(2); c = SB.cut;
    if (!c) no(AG.said.slice(words0).join(' ') || hint || 'The saw did not go in.');
    if (!c.rip && !c.flush) { const ka = r2(fromLeft(p, c.lx - c.k / 2)), kb = r2(fromLeft(p, c.lx + c.k / 2)), lo = Math.min(ka, kb), hi = Math.max(ka, kb);
      how += '; the blade went in from ' + lo + ' to ' + hi + ' cm from the left end' + (Math.abs((waste === 'right' ? lo : hi) - cm) > 0.03 ? ', not at ' + r2(cm) + ' cm: the game would not put it there' : ''); }
  } else how = 'carrying on with the cut already started';
  if (document.hidden) no('The Kerf tab went to the background.');
  // the strokes: the button held and the pointer up and down, about 600 pixels a second, until the part comes apart
  const T0 = performance.now(), cx = PT.x || window.innerWidth / 2, cy = PT.y || window.innerHeight / 2; let y = cy, dir = -1, strokes = 0;
  ptr('pointermove', cx, cy); await frame(); ptr('pointerdown', cx, cy);
  try { while (SB.cut && performance.now() - T0 < 120000 && !(signal && signal.aborted) && !document.hidden) { if (!S.down) ptr('pointerdown', cx, y); /* let go by a real mouse moving over the bench: pressed again */ y += dir * 10; if (Math.abs(y - cy) >= 110) { dir = -dir; strokes++; } ptr('pointermove', cx, y); await frame(); } }
  finally { ptr('pointerup', PT.x, PT.y); }
  await frames(3); const words = AG.said.slice(words0);
  if (SB.cut) { const k = SB.cut; return 'Not through yet: ' + r2(k.depth * 10) + ' of ' + r2((k.down ? k.stop : k.he * 2) * 10) + ' mm after ' + strokes + ' strokes' + (signal && signal.aborted ? ' (stopped)' : '') + '. Call kerf_saw again on part ' + k.p.id + ' to carry on.' + (words.length ? '\nThe game said: ' + words.join(' ') : ''); }
  const made = SB.pieces.filter(q => !was.includes(q.id)).sort((u, v) => u.mesh.position.clone().sub(O).dot(R) - v.mesh.position.clone().sub(O).dot(R));
  return 'Sawn through in ' + strokes + ' strokes, ' + how + '.' + (hint ? '\nBefore the saw went in, the game said: ' + hint : '') + (words.length ? '\nAs it came apart, the game said: ' + words.join(' ') : '') +
    '\nPart ' + p.id + ' is now ' + (made.length === 2 ? 'part ' + made[0].id + ' on the left, ' + cmOf(made[0].L) + ', and part ' + made[1].id + ' on the right, ' + cmOf(made[1].L) : made.length ? made.map(q => 'part ' + q.id + ', ' + cmOf(q.L)).join(', ') : 'still one part') + '.';
}

/* ---------- the tools the agent is given */
const json = o => JSON.stringify(o, null, 1);
const TOOLDEFS = [
  { name: 'kerf_read_bench', readOnly: true,
    description: 'Reads the Kerf woodworking bench: which screen is open, the plan and its cut list (and how many of each part are made), the tool in hand, and every part on the bench with its id, species, stock, length in cm, width and thickness in mm, how it lies, and its pencil lines (lines across are given in cm from the part\'s left end: the end on the left as the bench is seen from the front). Call it first, and again after a cut, since a part sawn in two becomes two parts with new ids.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => json(benchInfo()) },
  { name: 'kerf_open_workshop',
    description: 'Opens the workshop with a plan, or an empty bench for free build, as choosing a card among the plans does. A plan brings its cut list and a see-through model; parts already on the bench stay. Plans: ' + PLANS.map(p => p.id + ' (' + p.name + ', ' + p.parts.length + ' parts)').join(', ') + '.',
    inputSchema: { type: 'object', properties: { plan: { type: 'string', enum: ['free'].concat(PLANS.map(p => p.id)), description: 'A plan id, or "free" for an empty bench with no plan.' } }, required: ['plan'] },
    run: async a => { const id = a.plan === 'free' ? null : a.plan; if (id && !PLANS.some(p => p.id === id)) no('There is no plan "' + a.plan + '".'); openWorkshop(id); await frames(2); return 'The workshop is open' + (id ? ' with the plan for the ' + SB.plan.name.toLowerCase() + '.' : ', free build.') + '\n' + json({ plan: planInfo(), parts: SB.pieces.map(partInfo) }); } },
  { name: 'kerf_take_timber',
    description: 'Pulls a 120 cm length of timber from the rack onto the bench, as clicking a size on the timber rack does, and puts the Hand back in hand. Stock: ' + STOCK.map(s => s.id + ' (' + s.name + ')').join(', ') + '. Board sizes are thickness × width in mm.',
    inputSchema: { type: 'object', properties: { stock: { type: 'string', enum: STOCK.map(s => s.id) }, species: { type: 'string', enum: Object.keys(SPECIES), description: 'pine is soft and quick to saw; oak hard and slow; walnut dense and dark. Default pine.' } }, required: ['stock'] },
    run: async a => { await readyToWork(); if (SB.cut) no('The saw is still in a cut. Saw it through first.'); const st = STOCKBY[a.stock]; if (!st) no('There is no stock "' + a.stock + '".');
      const sp = SPECIES[a.species] ? a.species : 'pine'; if (sp !== SB.sp) { SB.sp = sp; fillTimber(); } const p = spawn(st, STOCK_LEN);      // the rack shows that species after, as its own button leaves it thunk(); setTool('hand'); canvas.focus(); for (let i = 0; i < 40 && p.mesh.position.y > 100; i++) await frame(); await frames(3);
      return 'Part ' + p.id + ' is on the bench. The Hand is in hand.\n' + json(partInfo(p)); } },
  { name: 'kerf_pick_tool',
    description: 'Takes a tool in hand from the tool chest. For marking and sawing: "pencil" (a pencil line) or "shirabiki" (a marking knife, a finer line); "panel" (Western hand saw, cuts on the push, 2 mm kerf), "ryoba" (Japanese, on the pull, 1 mm), "dozuki" (fine backsaw, 0.5 mm, slow, never binds), "frame" (Chinese frame saw, 1.5 mm). "hand" moves parts. The other tools can be held, but kerf_mark_line and kerf_saw are the actions offered here.',
    inputSchema: { type: 'object', properties: { tool: { type: 'string', enum: TOOLS.map(t => t.id) } }, required: ['tool'] },
    run: async a => { await readyToWork(); const t = TB[a.tool]; if (!t) no('There is no tool "' + a.tool + '".'); if (SB.cut) no('The saw is still in a cut in part ' + SB.cut.p.id + '. Saw it through first (kerf_saw).');
      setTool(t.id); await frame(); return 'In hand: ' + t.name + (t.native ? ' ' + t.native : '') + (t.from ? ' (' + t.from + ')' : '') + '. ' + (t.card || '') + (t.kerf ? ' Its kerf is ' + r2(t.kerf * 10) + ' mm.' : '') + '\nHow a player uses it: ' + t.say; } },
  { name: 'kerf_mark_line',
    description: 'With the pencil or the shirabiki in hand, draws a line across a part lying on the bench, at a distance from its left end (the end on the left as the bench is seen from the front), along the square from edge to edge of the face that is up. The game places it to the half millimetre, as the arrow keys do. Says where the line went, in the game\'s own words, or why it was not drawn.',
    inputSchema: { type: 'object', properties: { part: { type: 'integer', description: 'The part id, from kerf_read_bench.' }, at_cm: { type: 'number', description: 'Where the line goes: cm from the part\'s left end, to 0.05 cm.' }, angle_deg: { type: 'number', enum: SAW_ANGLES, description: '0 for square across (the default); otherwise a bevel line at that angle, on a board lying on its face.' } }, required: ['part', 'at_cm'] },
    run: markLineAcross },
  { name: 'kerf_saw',
    description: 'With a saw in hand, saws a part lying on the bench across the grain, through. The saw is brought to the place at at_cm from the left end: if a pencil line is there it takes the line, with the kerf (the wood the blade turns to dust) on the waste side, so the other piece keeps the full length up to the line; with no line there, it is set there with the arrow keys, the kerf again on the waste side. Then it is stroked up and down until the part falls in two (a few seconds; up to two minutes in hard wood). The cut is real and permanent, as for a player, though kerf_undo takes it back. Returns the two new parts and their lengths, or the game\'s reason for not sawing.',
    inputSchema: { type: 'object', properties: { part: { type: 'integer', description: 'The part id, from kerf_read_bench.' }, at_cm: { type: 'number', description: 'Where to saw: cm from the part\'s left end. To saw on a pencil line, give where the line is (kerf_read_bench lists them).' }, waste: { type: 'string', enum: ['left', 'right'], description: 'Which side of the line is waste, and takes the kerf. Default right: the piece to the left of the line keeps at_cm.' }, angle_deg: { type: 'number', enum: SAW_ANGLES, description: 'The saw\'s angle across a board lying on its face (a mitre at 45). Default 0, square.' } }, required: ['part', 'at_cm'] },
    run: saw },
  { name: 'kerf_check_plan', readOnly: true,
    description: 'Checks the parts on the bench against the plan\'s cut list, as the "Check against plan" button does, and returns the report: each row of the cut list with the plan\'s length and yours, and a score out of 100. The report stays open on the screen until the next action.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => { if (!SB.on) no('The workshop is not open. Call kerf_open_workshop first.'); if (!SB.plan) no('There is no plan open (free build), so there is nothing to check against. Open one with kerf_open_workshop.'); sbCheck(); await frame();
      const rows = [...$('rrows').children].map(tr => [...tr.children].map(td => td.textContent)); return $('rsub').textContent + '. ' + $('rgrade').textContent + '. ' + $('rnote').textContent + '\n' + json(rows.map(r => ({ check: r[0], plan: r[1], yours: r[2] }))); } },
  { name: 'kerf_undo',
    description: 'Takes back the last thing done to the bench (one cut, one line, one length of timber pulled), as Cmd+Z does. Up to sixty steps.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => { await readyToWork(); const said = AG.said.length; await frames(2); await undo(); await frames(2); return (AG.said.slice(said).join(' ') || 'Done.') + '\n' + json({ parts: SB.pieces.map(partInfo) }); } }];

const reply = text => OLD ? { content: [{ type: 'text', text }] } : text;
for (const d of TOOLDEFS) {
  const def = { name: d.name, description: d.description, inputSchema: d.inputSchema, annotations: { readOnlyHint: !!d.readOnly },
    execute: async (input, more) => {
      const a = typeof input === 'string' ? (() => { try { return JSON.parse(input || '{}'); } catch (e) { return {}; } })() : input || {}, signal = more && (more instanceof AbortSignal ? more : more.signal);
      if (AG.busy && !d.readOnly) return reply('Not done: another Kerf action is still going. Wait for it to finish.');
      if (!d.readOnly) AG.busy = true;
      try { return reply(await d.run(a, signal)); }
      catch (e) { if (e instanceof No) return reply('Not done: ' + e.message); console.error(e); return reply('Not done: something went wrong in the game (' + (e && e.message || e) + ').'); }
      finally { if (!d.readOnly) AG.busy = false; }
    } };
  try { const r = MC.registerTool(def); if (r && typeof r.catch === 'function') r.catch(e => console.warn('Kerf: WebMCP tool ' + d.name + ' was not registered.', e)); }
  catch (e) { console.warn('Kerf: WebMCP tool ' + d.name + ' was not registered.', e); }
}
}
}
