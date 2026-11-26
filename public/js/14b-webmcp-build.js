// Kerf · WebMCP, the second part: looking at the bench, moving and turning parts, drilling, and joining them with glue, nails and the mallet.
'use strict';
/* Nothing here runs where the browser has no WebMCP (KMCP is null; 14-webmcp.js). A spot on a part is a face of it, named by the way it looks on the bench (top, front, back,
   left, right: front is toward the player), and a place on that face in cm from the part's box: from_left_cm (from its left side, x), from_front_cm (from its front, z),
   from_bottom_cm (from its bottom, y); a face uses the two that lie in it, and the middle of the face where one is not given. The view is turned to look at that face, the
   pointer brought over the spot, and it has to land there on that part, as a player's would; if another part is in the way from every side tried, the agent is told which.
   Moving goes as the Hand's drag goes (parts are solid and stop against each other, snap face to face within 7 mm, climb onto anything up to 4 cm high, a dowel finds a hole
   of its size, and what is let go comes down unless something holds it), or as the arrow keys and Page Up and Down go (a millimetre or a centimetre a press, no snapping,
   and what is lifted stays in the air, held, until it is let go). Turning is the R, T and F keys' turn, 15° a step. */
if (KMCP) {
const { AG, No, r2, frame, frames, sleep, no, saidSince, ptr, PT, key, click, partOf, ends, way, faceName, box3, partInfo, readyToWork, inHand, screenOf, settleCam, tipNow, json, PARTP, TOOLP } = KMCP;
const FACES = { top: V3(0, 1, 0), front: V3(0, 0, 1), back: V3(0, 0, -1), left: V3(-1, 0, 0), right: V3(1, 0, 0), bottom: V3(0, -1, 0) };
const LOOK = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 };
const SPOTP = { face: { type: 'string', enum: ['top', 'front', 'back', 'left', 'right'], description: 'The face of the part that looks that way on the bench (front is toward the player). Default top.' },
  from_left_cm: { type: 'number', description: 'cm from the left side (smallest x) of the part\'s box. For the top, front and back faces.' }, from_front_cm: { type: 'number', description: 'cm from the front (largest z) of the part\'s box. For the top, left and right faces.' },
  from_bottom_cm: { type: 'number', description: 'cm up from the bottom of the part\'s box. For the front, back, left and right faces.' } };
const RC = new THREE.Raycaster();
function spotOf(p, a) {                                      // the point on the part's face asked for, found as the wood is, by a ray from outside
  const f = a.face || 'top'; if (f === 'bottom') no('The face that looks down cannot be reached on the bench. Turn the part over first (kerf_turn_part).'); const n = FACES[f]; if (!n) no('face has to be top, front, back, left or right.');
  const b = p.box, c = b.getCenter(V3(0, 0, 0)), size = b.getSize(V3(0, 0, 0)), o = c.clone();
  const set = (k, v, i, lo) => { if (v == null) return; v = Number(v); if (!(v >= 0 && v <= size.getComponent(i) + 1e-6)) no(k + ' has to be between 0 and ' + r2(size.getComponent(i)) + ' on part ' + p.id + ' (its box is ' + r2(size.x) + ' × ' + r2(size.y) + ' × ' + r2(size.z) + ' cm).'); o.setComponent(i, lo ? b.min.getComponent(i) + v : b.max.getComponent(i) - v); };
  if (f !== 'left' && f !== 'right') set('from_left_cm', a.from_left_cm, 0, true); if (f !== 'top') set('from_bottom_cm', a.from_bottom_cm, 1, true); if (f !== 'front' && f !== 'back') set('from_front_cm', a.from_front_cm, 2, false);
  const i = Math.abs(n.x) ? 0 : Math.abs(n.y) ? 1 : 2; o.setComponent(i, (n.getComponent(i) > 0 ? b.max : b.min).getComponent(i) + n.getComponent(i) * 5);
  RC.set(o, n.clone().negate()); const h = RC.intersectObject(p.mesh, false)[0]; if (!h) no('There is no wood of part ' + p.id + ' at that spot, looking at it from the ' + f + '.');
  const wn = h.face.normal.clone().transformDirection(p.mesh.matrixWorld); if (wn.dot(n) < 0.5) no('At that spot, part ' + p.id + ' seen from the ' + f + ' is not a face looking ' + (f === 'top' ? 'up' : 'to the ' + f) + ', or within 60° of it (it is an edge, a steep slope or a hole). Move the spot, or turn the part.');
  return { w: h.point.clone(), n, f, b: b.clone() };
}
const INFACE = { top: ['from_left_cm', 'from_front_cm'], front: ['from_left_cm', 'from_bottom_cm'], back: ['from_left_cm', 'from_bottom_cm'], left: ['from_front_cm', 'from_bottom_cm'], right: ['from_front_cm', 'from_bottom_cm'] };
const around = (s, w) => { const all = { from_left_cm: r2(w.x - s.b.min.x), from_front_cm: r2(s.b.max.z - w.z), from_bottom_cm: r2(w.y - s.b.min.y) }, o = {}; for (const k of INFACE[s.f]) o[k] = all[k]; return o; };      /* the two that lie in the face */
async function aimSpot(p, a, dist, opt) {                    // the view turned to the face, the pointer over the spot. Tries a few views, as a player leans to see past what is in the way. opt.az: look from that side only (it decides which way is up on the screen); opt.fit: points that must be in view too
  const s = spotOf(p, a), o = opt || {}, base = o.az != null ? o.az : s.f === 'top' ? Math.atan2(-ends(p).right.z, ends(p).right.x) : LOOK[s.f], tries = o.az != null ? (s.f === 'top' ? [[0, 0.08], [0, 0.3], [0, 0.55]] : [[0, 1.2], [0, 1.45], [0, 0.85]]) : s.f === 'top' ? [[0, 0.08], [0, 0.5], [Math.PI / 2, 0.5], [Math.PI, 0.5], [-Math.PI / 2, 0.5]] : [[0, 1.2], [0, 1.45], [0, 0.85], [0.6, 1.2], [-0.6, 1.2]];
  if (o.fit && o.fit.length) { let far = 0; for (const w of o.fit) far = Math.max(far, w.distanceTo(s.w)); dist = clamp(Math.max(dist || 0, far / (Math.tan(camera.fov * Math.PI / 360) * Math.min(1, camera.aspect) * 0.8)), 12, 160); }      /* the whole line on the screen, and no further off than that: a pixel is then as small as it can be */
  let other = null;
  for (const [daz, pol] of tries) {
    cam.t.copy(s.w); cam.pan.set(0, 0, 0); cam.uaz = cam.upol = 0; cam.az = base + daz; cam.pol = pol; cam.d = dist || 32; cam.zoom = 1; cam.fast = 3; await settleCam();
    SB.fine = S.fine = null; const [x, y] = screenOf(s.w); if (x < 4 || y < 4 || x > window.innerWidth - 4 || y > window.innerHeight - 4) continue;
    ptr('pointermove', x + 6, y + 4); await frame(); ptr('pointermove', x, y); await frames(3);
    const pk = sbPick(), q = pk && pk.object.userData.p; if (q === p && pk.point.distanceTo(s.w) < 0.25) return { x, y, pk, s }; if (q && q !== p) other = q;
  }
  no(other ? 'Part ' + other.id + ' is in the way of that spot on the ' + s.f + ' of part ' + p.id + ', from every side the hand can get at it. Move it, or work on the part before it goes together.' : 'The pointer could not be brought onto that spot on part ' + p.id + '.');
}
async function anySpot(p, a) { if (a.face || a.from_left_cm != null || a.from_front_cm != null || a.from_bottom_cm != null) return aimSpot(p, a); let last;      // where it is not said: the middle of whichever face can be got at
  for (const face of ['top', 'front', 'right', 'left', 'back']) { try { return await aimSpot(p, { face }); } catch (e) { if (!(e instanceof Error)) throw e; last = e; } } throw last; }

/* ---------- the same step again, in a row or a grid: holes, recesses, outlines. Every place is worked out on the part as it was before the first, and kept there however the part's box
   shrinks or its number changes as the work goes on (a chisel's recess or a fret saw's cut can make it a new part); each step is the tool's own, with its own refusals */
const REPEATP = { type: 'object', description: 'Do it again in a row, or a grid of rows: count in a row, each step_cm further on the face, and rows of them, each row_step_cm further. Steps are [a, b] in the face\'s own pair of cm (on the top [from_left, from_front]). At most 120 in all. A refusal stops the rest, and says how many were done.',
  properties: { count: { type: 'integer', description: 'How many in a row, 1 to 60. Default 1.' }, step_cm: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, description: 'From one to the next in a row, [a, b] cm.' }, rows: { type: 'integer', description: 'How many rows, 1 to 30. Default 1.' }, row_step_cm: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, description: 'From one row to the next, [a, b] cm.' } } };
const NTH = k => k + (k % 10 === 1 && k % 100 !== 11 ? 'st' : k % 10 === 2 && k % 100 !== 12 ? 'nd' : k % 10 === 3 && k % 100 !== 13 ? 'rd' : 'th');
function repeatable(run, move) {                             // move(a, da, db, drift): the input with its places moved by [da, db] on the face, and by how far the box has drifted, per measure
  return async (a, signal) => {
    if (!a.repeat) return run(a, signal);
    const R = a.repeat, n = Math.round(Number(R.count) || 1), m = Math.round(Number(R.rows) || 1), st = R.step_cm || [0, 0], rs = R.row_step_cm || [0, 0];
    if (!(n >= 1 && n <= 60 && m >= 1 && m <= 30) || n * m > 120) no('repeat: count 1 to 60, rows 1 to 30, at most 120 in all.'); if (![st, rs].every(v => Array.isArray(v) && v.length === 2 && v.every(x => isFinite(Number(x))))) no('repeat: step_cm and row_step_cm are [a, b] in cm.');
    let id = Number(a.part); const b0 = partOf(id).box.clone(), done = []; UNDO.busy = true;      /* the whole row is one step for undo: the bench is not taken down between one and the next */
    try { for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i + 1; if (signal && signal.aborted) no('Stopped after ' + done.length + ' of ' + n * m + '.');
      const b = partOf(id).box, drift = { from_left_cm: b0.min.x - b.min.x, from_front_cm: b.max.z - b0.max.z, from_bottom_cm: b0.min.y - b.min.y };
      const one = move(Object.assign({}, a, { part: id, repeat: null }), i * Number(st[0]) + j * Number(rs[0]), i * Number(st[1]) + j * Number(rs[1]), drift);
      let t; AG.last = null; try { t = await run(one, signal); } catch (e) { if (e instanceof No) no('The ' + NTH(k) + ' of ' + n * m + (m > 1 ? ' (row ' + (j + 1) + ', number ' + (i + 1) + ')' : '') + ' was not done: ' + e.message + (done.length ? ' The ' + done.length + ' before it were, and stay.' : '') + (AG.last != null || id !== Number(a.part) ? ' The work is on part ' + id + '.' : '')); throw e; }
      done.push(t.split('\n')[0]); if (AG.last != null) id = AG.last;
    } } finally { UNDO.busy = false; }
    return 'Done ' + n * m + ' times' + (m > 1 ? ', ' + m + ' rows of ' + n : '') + '.\n' + done.map((l, k) => (k + 1) + '. ' + l).join('\n') + '\nThe work is on part ' + id + '.\n' + json(partInfo(partOf(id)));
  };
}
const PAIRK = { top: ['from_left_cm', 'from_front_cm'], front: ['from_left_cm', 'from_bottom_cm'], back: ['from_left_cm', 'from_bottom_cm'], left: ['from_front_cm', 'from_bottom_cm'], right: ['from_front_cm', 'from_bottom_cm'] };
const movePair = (f, ab, da, db, drift) => { const k = PAIRK[f || 'top']; return [Number(ab[0]) + da + drift[k[0]], Number(ab[1]) + db + drift[k[1]]]; };      /* a point [a, b] on the face */
const moveSpot = (a, da, db, drift) => { const k = PAIRK[a.face || 'top']; if (a[k[0]] == null || a[k[1]] == null) no('To repeat, give the spot\'s ' + k.join(' and ') + '.'); [a[k[0]], a[k[1]]] = movePair(a.face, [a[k[0]], a[k[1]]], da, db, drift); return a; };

/* ---------- looking */
const AZ = { front: 0, front_right: Math.PI / 4, right: Math.PI / 2, back_right: 3 * Math.PI / 4, back: Math.PI, back_left: -3 * Math.PI / 4, left: -Math.PI / 2, front_left: -Math.PI / 4, top: 0 };
function picture(big) {                                      // the bench as it is seen now, with nothing of the hand's in it: no tool, no guide lines, no glow round what is selected
  const hide = [selBox, measLine, outLine, doneLine, ghostLine, kerfPrev, ringPrev, ...TAPE.dots, TAPE.hook, TAPE.blade, MARKS.sq, ...MARKS.dots, AIM.g].filter(Boolean).concat(Object.values(tools)).filter(o => o.visible);
  for (const o of hide) o.visible = false; selGlow([]); renderer.render(scene, camera); for (const o of hide) o.visible = true;
  const src = renderer.domElement, W = big ? 1280 : 640, k = W / src.width, c = document.createElement('canvas'); c.width = W; c.height = Math.round(src.height * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', big ? 0.85 : 0.75);
}
async function view(a) {
  await readyToWork(); const from = a.from || 'front_left'; if (a.azimuth_deg == null && !(from in AZ)) no('from has to be one of ' + Object.keys(AZ).join(', ') + '.');
  if (a.plan_model && SB.ghost && (a.plan_model === 'show') !== SB.ghostOn) toggleGhost();      /* the Plan model button */
  const ps = a.part != null ? groupOf(partOf(a.part)) : SB.pieces.filter(p => !p.gone); const b = new THREE.Box3(); for (const p of ps) b.union(p.box); if (b.isEmpty()) b.set(V3(-60, 0, -25), V3(60, 10, 25));
  if (a.part == null && a.plan_model !== 'hide' && SB.ghost && SB.ghostOn) b.union(new THREE.Box3().setFromObject(SB.ghost));
  const el2 = a.elevation_deg != null ? clamp(Number(a.elevation_deg), 2, 88) : from === 'top' ? 88 : 22, az = a.azimuth_deg != null ? Number(a.azimuth_deg) * Math.PI / 180 : AZ[from];
  cam.uaz = cam.upol = 0; cam.az = az; cam.pol = (90 - el2) * Math.PI / 180; cam.d = 120; lookAt(b, 2.4 / clamp(Number(a.zoom) || 1, 0.25, 4), true); cam.fast = 3; await settleCam(); await frames(2);
  const where = (a.azimuth_deg != null ? 'from ' + r2(Number(a.azimuth_deg)) + '° round (0 is the front, 90 the right)' : 'from the ' + from.replace('_', '-')) + ', ' + r2(el2) + '° above';
  let out = 'Looking at ' + (a.part != null ? 'the piece with part ' + a.part + ' (parts ' + ps.map(p => p.id).join(', ') + ')' : 'everything on the bench') + ' ' + where + '. The plan model is ' + (SB.ghost && SB.ghostOn ? 'shown' : 'hidden') + '.';
  if (a.image !== false) out += '\nThe picture, ' + (a.size === 'large' ? '1280' : '640') + ' pixels wide, as a JPEG data URL on the next line:\n' + picture(a.size === 'large');
  return out;
}

/* ---------- moving and turning */
function grip(p, whole) {                                    // the part, or the whole joined piece, taken in the Hand
  const ps = groupOf(p); if (ps.length > 1 && !whole) no('Only one part of a joined piece is selected. Part ' + p.id + ' is joined to ' + ps.filter(q => q !== p).map(q => q.id).join(', ') + ': give whole_piece true to take the whole of it (a double-click with the Hand), or knock it loose with the mallet first.');
  if (SB.tool !== 'hand') setTool('hand'); SB.sel = p; SB.hold = ps.length > 1 ? p.grp : 0; renderOpts(); return ps;
}
function stoppedBy(ps, d) {                                  // what a move that came up short ran into
  const b = gbox(ps).clone().expandByScalar(0.12), g = ps[0].grp, hit = SB.pieces.filter(q => q.grp !== g && q.box.intersectsBox(b)).map(q => q.id);
  const c = gbox(ps).getCenter(V3(0, 0, 0)); return hit.length ? 'part' + (hit.length > 1 ? 's ' : ' ') + hit.join(', ') : Math.abs(c.x) > 114 || Math.abs(c.z) > 44 ? 'the edge of the bench' : 'nothing it could get past';
}
const moved = (ps, b0) => { const b = gbox(ps); return [b.min.x - b0.min.x, b.min.y - b0.min.y, b.min.z - b0.min.z]; };
function report(ps, b0, ask, said0) {
  const m = moved(ps, b0), short = [0, 1, 2].filter(i => Math.abs(ask[i] - m[i]) > 0.06), words = saidSince(said0);
  return 'Moved ' + m.map(r2).map((v, i) => 'xyz'[i] + ' ' + (v >= 0 ? '+' : '') + v).join(', ') + ' cm' + (short.length ? ' (asked ' + ask.map(r2).map((v, i) => 'xyz'[i] + ' ' + v).join(', ') + '; it stopped against ' + stoppedBy(ps) + ')' : '') + '.' + (words ? '\nThe game said: ' + words : '') + '\n' + json(ps.map(partInfo));
}
function target(ps, a) {                                     // to: where the box's lowest, leftmost, rearmost corner is to go; by: how far
  const b = gbox(ps), t = a.to_cm || {}, d = a.by_cm || {}; return [0, 1, 2].map(i => { const k = 'xyz'[i]; return t[k] != null ? Number(t[k]) - b.min.getComponent(i) : d[k] != null ? Number(d[k]) : 0; });
}
async function drag(a) {                                     // the Hand's drag across the bench (sbMove's hand branch, then sbUp)
  await readyToWork(); if (SB.cut) no('The saw is still in a cut. Saw it through first.'); const p = partOf(a.part), ps = grip(p, a.whole_piece), b0 = gbox(ps).clone(), said = AG.said.length, ask = target(ps, a);
  if (Math.abs(ask[1]) > 0.001) no('The Hand\'s drag slides a part across the bench. To lift it or lower it use kerf_nudge_part (Page Up and Down), which holds it in the air.');
  const dr = { p, ps, dowel: p.float && dowelIn(p) }, x0 = p.mesh.position.x, z0 = p.mesh.position.z, n = Math.max(1, Math.ceil(Math.hypot(ask[0], ask[2]) / 0.8)); let tx0 = x0, tz0 = z0;
  SB.drag = { p, ps, y: p.mesh.position.y, off: V3(0, 0, 0), lift: false, dowel: dr.dowel };      /* held, as a drag holds it: the bench is not taken down for undo halfway */
  try { for (let i = 1; i <= n; i++) {
    const tx = x0 + ask[0] * i / n, tz = z0 + ask[2] * i / n, hx = tx - tx0, hz = tz - tz0; tx0 = tx; tz0 = tz; const b = gbox(ps), cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    if (p.st.kind === 'round' && ps.length === 1) drawTo(p);
    slide(ps, clamp(cx + tx - p.mesh.position.x, -118, 118) - cx, clamp(cz + tz - p.mesh.position.z, -46, 46) - cz); snapGroup(ps, 'xz');
    if (dowelSnap(p, ps, dr, hx, hz)) dr.dowel = true; else { if (dr.dowel) { dr.dowel = false; for (const r of ps) r.float = false; } holeSnap(ps); if (!p.float) fall(ps); }
    if (i % 4 === 0) await frame();
  } } finally { SB.drag = null; }
  if (ps[0].float && !dr.dowel && !pinched(ps)) for (const q of ps) q.float = false; settleAll(); await frames(2);      /* let go: it comes down, unless it sits in a hole or is pressed between two parts */
  return report(ps, b0, ask, said) + (dr.dowel ? '\nThe dowel has found its hole and sits in it.' : '');
}
async function nudge(a) {                                    // the arrow keys and Page Up and Down: 1 mm a press, 10 mm with Shift; then X to let go
  await readyToWork(); if (SB.cut) no('The saw is still in a cut. Saw it through first.'); const p = partOf(a.part), ps = grip(p, a.whole_piece), b0 = gbox(ps).clone(), said = AG.said.length, ask = target(ps, a).map(v => Math.round(v * 10) / 10);
  const keys = [['arrowleft', 'arrowright'], ['pagedown', 'pageup'], ['arrowup', 'arrowdown']];
  for (const i of [1, 0, 2]) { if (i === 1 && ask[1] < 0) continue; const v = ask[i], k = keys[i][v > 0 ? 1 : 0], big = Math.floor(Math.abs(v) + 1e-6), small = Math.round((Math.abs(v) - big) * 10);      /* up first, then across, then down: lifted over, and set down */
    for (let j = 0; j < big; j++) key(k, true); for (let j = 0; j < small; j++) key(k, false); }      /* no frame between: the whole nudge is one step for undo */
  if (ask[1] < 0) { const v = -ask[1], big = Math.floor(v + 1e-6), small = Math.round((v - big) * 10); for (let j = 0; j < big; j++) key('pagedown', true); for (let j = 0; j < small; j++) key('pagedown', false); }
  await frames(2);
  const held = report(ps, b0, ask, said); if (!a.let_go) return held + (ps[0].float ? '\nIt is held in the air where it is, until let go (let_go true).' : '');
  const y0 = gbox(ps).min.y; key('x'); await frames(3); const fell = y0 - gbox(ps).min.y;
  return held.split('\n')[0] + '\nLet go: ' + (fell > 0.005 ? 'it came down ' + r2(fell) + ' cm and rests there.' : 'it rests where it is.') + (saidSince(said) && !held.includes(saidSince(said)) ? '\nThe game said: ' + saidSince(said) : '') + '\n' + json(ps.map(partInfo));
}
async function turnPart(a) {
  await readyToWork(); if (SB.cut) no('The saw is still in a cut. Saw it through first.'); const p = partOf(a.part), ps = grip(p, a.whole_piece), deg = Number(a.degrees), said = AG.said.length;
  if (!(Math.abs(deg) >= 15 && Math.abs(deg) <= 360 && Math.abs(deg / 15 - Math.round(deg / 15)) < 1e-6)) no('degrees has to be a multiple of 15 (a key press with Shift is 15°, without it 90°), from -360 to 360.');
  const ax = { vertical: 1, x: 0, z: 2 }[a.axis || 'vertical']; if (ax == null) no('axis has to be vertical, x or z.');
  const q0 = ps.map(q => q.mesh.quaternion.clone()); turn(ps, AXV[ax], deg * Math.PI / 180); settleAll(); await frames(3);
  const did = ps.some((q, i) => q.mesh.quaternion.angleTo(q0[i]) > 1e-3), words = saidSince(said);
  if (!did) no(words || 'It would not turn there.');
  return 'Turned ' + deg + '° about the ' + (a.axis || 'vertical') + ' axis.' + (words ? '\nThe game said: ' + words : '') + '\n' + json(ps.map(partInfo));
}

/* ---------- drilling */
async function drill(a, signal) {
  await readyToWork(); const t = await inHand(a, t => t.kind === 'drill', 'Give tool "cordless", "brace", "kiri" or "wuzuan" to drill.'), p = partOf(a.part);
  const bit = Number(a.bit_mm) / 10, i = t.bits.findIndex(b => Math.abs(b - bit) < 1e-3); if (i < 0) no('The ' + t.name.toLowerCase() + ' takes bits of ' + t.bits.map(b => r2(b * 10)).join(', ') + ' mm.');
  for (let n = 0; n < 8 && bitI(t) !== i; n++) key(bitI(t) < i ? ']' : '['); await frame(); if (SB.tool !== t.id || bitI(t) !== i) no('The bit could not be set to ' + a.bit_mm + ' mm.');
  const thru = !!a.through, want = thru ? Infinity : Number(a.depth_mm) / 10; if (!thru && !(want > 0)) no('Give depth_mm, or through true.');
  const s = await aimSpot(p, a, 30), hint = tipNow(), said = AG.said.length;
  ptr('pointerdown', s.x, s.y); await frame(); const d0 = SB.drill; if (!d0) { ptr('pointerup', s.x, s.y); no(saidSince(said) || hint || 'The drill did not go in.'); }
  const h = d0.h, T0 = performance.now(); let ang = 0, next = null;
  try {
    while (SB.drill === d0 && h.depth < want - 1e-4 && performance.now() - T0 < 90000 && !(signal && signal.aborted) && !document.hidden) {
      if (t.power) { await frame(); continue; }
      const rate = t.gain / SPECIES[p.sp].hard / Math.sqrt(h.d), px = clamp((want - h.depth) / rate, 0.6, 7); ang += px / 26;      /* a hand drill cuts as far as the pointer goes: turned in circles of 26 pixels, less as the depth comes near */
      ptr('pointermove', s.x + 26 * Math.cos(ang) - 26, s.y + 26 * Math.sin(ang)); await frame(); }
    if (SB.drill && SB.drill !== d0) next = SB.drill;
  } finally { ptr('pointerup', PT.x, PT.y); }
  await frames(2); const words = saidSince(said), w = p.mesh.localToWorld(V3(h.p[0], h.p[1], h.p[2]));
  if (h.depth < 0.05) no(words || 'No hole was made.'); const q = p.gone ? SB.pieces.find(o => o.holes.includes(h)) || SB.sel : p; if (q) AG.last = q.id;      /* a hole can make the game re-make a part (an angled end becomes a cut like any other): it has a new number then */
  return 'Drilled a ' + r2(h.d * 10) + ' mm hole into the ' + s.s.f + ' of part ' + p.id + ', ' + (h.through ? 'right through' : r2(h.depth * 10) + ' mm deep') + ', its centre at ' + json(around(s.s, w)).replace(/\n ?/g, ' ') + ' (asked ' + json(Object.fromEntries(['from_left_cm', 'from_front_cm', 'from_bottom_cm'].filter(k => a[k] != null).map(k => [k, a[k]]))).replace(/\n ?/g, ' ') + ').' +
    (next ? '\nThe bit went on into part ' + next.p.id + ' behind it, ' + r2(next.h.depth * 10) + ' mm.' : '') + (hint ? '\nThe game said, before it went in: ' + hint : '') + (words ? '\nThe game said: ' + words : '') + (q && q !== p ? '\nPart ' + p.id + ' is now part ' + q.id + '.' : '');
}

/* ---------- joining */
async function glue(a) {
  await readyToWork(); await inHand(a, t => t.kind === 'glue', 'Give tool "glue".'); const p = partOf(a.part), s = await anySpot(p, a), said = AG.said.length;
  await click(s.x, s.y); await frames(2); const words = saidSince(said), ps = groupOf(p);
  return (words || 'Nothing happened.') + '\nPart ' + p.id + ' is now in a piece of ' + ps.length + (ps.length > 1 ? ' parts: ' + ps.map(q => q.id).join(', ') : ' part') + '.';
}
async function nail(a) {
  await readyToWork(); const t = await inHand(a, t => t.kind === 'nail', 'Give tool "hammer" (wire nails), "genno" (wakugi) or "zhuding" (bamboo nails).'), p = partOf(a.part);
  if (a.length_mm != null) { const i = t.lens.findIndex(l => Math.abs(l - Number(a.length_mm) / 10) < 1e-3); if (i < 0) no('The ' + t.name.toLowerCase() + ' has ' + t.lens.map(l => r2(l * 10)).join(', ') + ' mm.'); for (let n = 0; n < 10 && lenI(t) !== i; n++) key(lenI(t) < i ? ']' : '['); await frame(); }
  const s = await aimSpot(p, a, 34), hint = tipNow(), said = AG.said.length; await click(s.x, s.y); if (!SB.nailing) no(saidSince(said) || hint || 'No nail was set.');
  let blows = 0; while (SB.nailing && blows < 40) { await sleep(120); await click(s.x, s.y); blows++; }
  const words = saidSince(said), ps = groupOf(p); return 'Set a ' + r2(t.lens[lenI(t)] * 10) + ' mm nail in the ' + s.s.f + ' of part ' + p.id + ' and struck it ' + blows + ' times.' + (hint ? '\nThe game said, before: ' + hint : '') + (words ? '\nThe game said: ' + words : '') + '\nPart ' + p.id + ' is in a piece of ' + ps.length + (ps.length > 1 ? ' parts: ' + ps.map(q => q.id).join(', ') : ' part') + '.';
}
async function mallet(a) {
  await readyToWork(); await inHand(a, t => t.kind === 'mallet', 'Give tool "mallet".'); const p = partOf(a.part), s = await anySpot(p, a), said = AG.said.length; await click(s.x, s.y); await sleep(800); await frames(2);
  const ps = groupOf(p); return (saidSince(said) || 'The blow fell, and nothing came of it.') + '\nPart ' + p.id + ' is in a piece of ' + ps.length + (ps.length > 1 ? ' parts: ' + ps.map(q => q.id).join(', ') : ' part') + '.';
}
async function scrap(a) {
  await readyToWork(); const p = partOf(a.part), ps = grip(p, a.whole_piece), ids = ps.map(q => q.id); key('delete'); await frames(2); if (ps.some(q => !q.gone)) no('It was not taken off the bench.');
  return 'Scrapped part' + (ids.length > 1 ? 's ' : ' ') + ids.join(', ') + '. (kerf_undo brings ' + (ids.length > 1 ? 'them' : 'it') + ' back.)';
}

const MOVEP = { part: PARTP, whole_piece: { type: 'boolean', description: 'Take the whole joined piece (as a double-click with the Hand). Needed for a part that is glued, nailed or driven into others.' },
  by_cm: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } }, description: 'How far to move, in cm: x to the right, y up, z toward the front.' },
  to_cm: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } }, description: 'Or where to: the place for the lowest, leftmost, rearmost corner of the box (box_cm.min), for each axis given.' } };
KMCP.register([
  { name: 'kerf_view', readOnly: true, lock: true,
    description: 'Turns the view to look at the bench, or at the piece a part is in, from a chosen side, and returns a picture of it (a JPEG data URL on the last line of the reply; image false for none). from: front, front_right, right, back_right, back, back_left, left, front_left (three-quarter views) or top; or azimuth_deg (0 front, 90 right, 180 back, -90 left) and elevation_deg (above the bench). The tool in hand and the guide lines are left out of the picture.',
    inputSchema: { type: 'object', properties: { from: { type: 'string', enum: Object.keys(AZ) }, azimuth_deg: { type: 'number' }, elevation_deg: { type: 'number', description: 'Degrees above the bench, 2 to 88. Default 22 (88 from the top).' }, part: { type: 'integer', description: 'Look at the piece this part is in. Default: everything on the bench.' }, zoom: { type: 'number', description: '1 frames it; 2 is twice as close.' }, plan_model: { type: 'string', enum: ['show', 'hide'], description: 'Show or hide the see-through plan model (it stays so).' }, image: { type: 'boolean', description: 'Default true.' }, size: { type: 'string', enum: ['small', 'large'], description: 'small 640 pixels wide (default), large 1280.' } } },
    run: view },
  { name: 'kerf_move_part',
    description: 'Slides a part (or with whole_piece, the joined piece it is in) across the bench as the Hand\'s drag does: by_cm or to_cm in x (right) and z (front). Parts are solid and stop against each other, snap face to face within 7 mm, and climb onto anything up to 4 cm high on the way; a dowel brought to a hole of its own size seats itself in it and stays there. When it is let go at the end it comes down onto whatever is under it, unless it sits in a hole or is pressed between two parts. To lift, hold in the air or lower a part, use kerf_nudge_part. Returns where it went, and what stopped it if it stopped short.',
    inputSchema: { type: 'object', properties: MOVEP, required: ['part'] },
    run: drag },
  { name: 'kerf_nudge_part',
    description: 'Moves a part (or with whole_piece, its joined piece) as the arrow keys and Page Up and Down do: in steps of 1 mm (10 mm with Shift), by_cm or to_cm in x (right), y (up) and z (front), with no snapping. It goes up first, then across, then down, so it can be lifted over things and set down on them, and it stops against any part in the way. Lifted, it is held in the air where it is left (a part held up is how a roof or a shelf is set in place before it is glued); let_go true then drops it (X), and it comes to rest on what is under it if its weight is over that, or falls. Returns where it went, and what stopped it.',
    inputSchema: { type: 'object', properties: Object.assign({}, MOVEP, { let_go: { type: 'boolean', description: 'After moving, let go of it (X): it comes down and rests.' } }), required: ['part'] },
    run: nudge },
  { name: 'kerf_turn_part',
    description: 'Turns a part (or with whole_piece, its joined piece) about its middle, as R, T and F do: about the vertical axis (R), the x axis running left to right (T) or the z axis running front to back (F), by a multiple of 15° (positive: anticlockwise looking from the right, from above, or from the front). Turned up on end, a board stands; turned onto a slope it lies down again unless it is held in the air or something holds it. If there is no room it is lifted clear first, as a hand would; the game says if it cannot be. Standing walls, a roof at a pitch held up before gluing, all start here.',
    inputSchema: { type: 'object', properties: { part: PARTP, axis: { type: 'string', enum: ['vertical', 'x', 'z'] }, degrees: { type: 'number', description: 'A multiple of 15, from -360 to 360.' }, whole_piece: MOVEP.whole_piece }, required: ['part', 'degrees'] },
    run: turnPart },
  { name: 'kerf_drill',
    description: 'Drills a hole of a chosen bit into a face of a part, at a spot, to a depth or right through. The spot: face (top, front, back, left, right: the face that looks that way on the bench) and its place on that face in cm from the part\'s box (from_left_cm, from_front_cm, from_bottom_cm). The bit is drawn to where pencil lines cross, a line, the middle or a whole centimetre from an edge when it is within a millimetre or two of one, as a hand sets its point; the reply says where the hole really is. Drills: "cordless" (6, 10, 19, 38 mm; fast, may go half a millimetre deep), "brace" (10, 19, 38 mm; exact), "kiri" (3, 6), "wuzuan" (6, 10). A through hole goes on into a part close behind it. Drill a part before it goes together, while its face can be got at. A dowel of the same size then seats itself in the hole (kerf_move_part). repeat drills a row or a grid of the same hole (vents, the holes a lattice\'s openings are sawn from).',
    inputSchema: { type: 'object', properties: Object.assign({ part: PARTP }, SPOTP, { bit_mm: { type: 'number' }, depth_mm: { type: 'number' }, through: { type: 'boolean' }, repeat: REPEATP, tool: TOOLP('"cordless", "brace", "kiri" or "wuzuan".') }), required: ['part', 'bit_mm'] },
    run: repeatable(drill, moveSpot) },
  { name: 'kerf_glue',
    description: 'With the glue: joins a part to everything it touches, as a click with the glue does. It holds only where flat faces lie against each other within half a millimetre, or a dowel sits in its hole; parts that touch only along a line or at a point are not glued, and the game says so. Glued parts then move and turn as one piece. The spot is optional (any face of the part that can be got at).',
    inputSchema: { type: 'object', properties: Object.assign({ part: PARTP }, SPOTP, { tool: TOOLP('"glue".') }), required: ['part'] },
    run: glue },
  { name: 'kerf_nail',
    description: 'With a hammer and nails ("hammer": wire nails 20 to 75 mm; "genno": wakugi 30 to 90 mm; "zhuding": bamboo nails 15 to 40 mm): sets a nail at a spot on a face and strikes it until its head is down. It goes square into the face, through the part and into what lies behind; if it reaches a part behind, the two are joined. The spot as for kerf_drill.',
    inputSchema: { type: 'object', properties: Object.assign({ part: PARTP }, SPOTP, { length_mm: { type: 'number' }, tool: TOOLP('"hammer", "genno" or "zhuding".') }), required: ['part'] },
    run: nail },
  { name: 'kerf_mallet',
    description: 'One blow of the mallet on a part: it drives home a joint the part sits in (a peg in its hole, a tenon in its mortise, a part in a notch), after which the parts hold each other without glue; on a dowel in a hole it drives the dowel further in; on a part already joined it knocks it loose. The spot is optional.',
    inputSchema: { type: 'object', properties: Object.assign({ part: PARTP }, SPOTP, { tool: TOOLP('"mallet".') }), required: ['part'] },
    run: mallet },
  { name: 'kerf_scrap',
    description: 'Takes a part (or with whole_piece, its joined piece) off the bench, as Delete does: offcuts and mistakes. kerf_undo brings it back.',
    inputSchema: { type: 'object', properties: { part: PARTP, whole_piece: MOVEP.whole_piece }, required: ['part'] },
    run: scrap }]);
Object.assign(KMCP, { aimSpot, anySpot, spotOf, around, SPOTP, FACES, grip, stoppedBy, REPEATP, repeatable, movePair, moveSpot, PAIRK, NTH, AZ });
}
