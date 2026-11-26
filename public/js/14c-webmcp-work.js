// Kerf · WebMCP, the third part: chisel recesses, fret-saw outlines, finishes, paint and carving, inscriptions, and sanding, planing and rasping.
'use strict';
/* Nothing here runs where the browser has no WebMCP (KMCP is null; 14-webmcp.js). Spots and places on a face are given as in 14b-webmcp-build.js: a face that looks top,
   front, back, left or right, and cm from the part's box. A shape or a line on a face is a list of points on it, each [a, b]: on the top, [from_left_cm, from_front_cm];
   on the front or the back, [from_left_cm, from_bottom_cm]; on the left or the right, [from_front_cm, from_bottom_cm]. The pointer is dragged through them as a hand
   draws, and what the game says comes back in its own words. */
if (KMCP) {
const { AG, r2, frame, frames, sleep, no, saidSince, ptr, PT, key, click, partOf, partInfo, readyToWork, inHand, screenOf, tipNow, json, PARTP, TOOLP, aimSpot, anySpot, spotOf, SPOTP } = KMCP;
const PAIR = { top: ['from_left_cm', 'from_front_cm'], front: ['from_left_cm', 'from_bottom_cm'], back: ['from_left_cm', 'from_bottom_cm'], left: ['from_front_cm', 'from_bottom_cm'], right: ['from_front_cm', 'from_bottom_cm'] };
function onFace(s, ab) {                                     // a point [a, b] on the plane of the face the spot is on: in the world, whether or not there is wood there
  const f = s.f, k = PAIR[f], w = s.w.clone(), b = s.b; const put = (name, v) => { if (name === 'from_left_cm') w.x = b.min.x + v; else if (name === 'from_front_cm') w.z = b.max.z - v; else w.y = b.min.y + v; };
  put(k[0], Number(ab[0])); put(k[1], Number(ab[1])); return w;
}
const atPair = (f, ab) => { const o = { face: f }; o[PAIR[f][0]] = Number(ab[0]); o[PAIR[f][1]] = Number(ab[1]); return o; };
async function dragThrough(pts, shift) {                     // the button held, the pointer drawn through screen points no more than 6 pixels at a time
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6)); for (let j = 1; j <= n; j++) { ptr('pointermove', x0 + (x1 - x0) * j / n, y0 + (y1 - y0) * j / n, shift); await frame(); } }
}
const changed = (p0, p) => { const a = partInfo(p); return a; };

/* ---------- the chisel: a rectangle dragged out on a face, then struck to the depth stop */
async function chisel(a, signal) {
  await readyToWork(); const t = await inHand(a, t => t.kind === 'chisel', 'Give tool "chisel" (2 mm a blow), "nomi" (4 mm) or "zao" (3 mm).'), p = partOf(a.part), f = a.face || 'top';
  if (!Array.isArray(a.from) || !Array.isArray(a.to)) no('Give from and to: two opposite corners of the recess on the face, each [a, b] in cm (' + PAIR[f] + ').');
  if (!!a.dovetail !== !!SB.dove) key('c');
  if (a.through) { if (!SB.thru) { SB.thru = true; renderOpts(); } }      /* the Through button */
  else { const want = Number(a.depth_mm) / 10; if (!(want > 0)) no('Give depth_mm, or through true.'); if (SB.thru) { SB.thru = false; renderOpts(); } for (let n = 0; n < 400 && Math.abs(SB.stop - want) > 0.01; n++) key(SB.stop < want ? ']' : '['); if (Math.abs(SB.stop - want) > 0.01) no('The depth stop goes from 1 to 300 mm, a millimetre at a time.'); }
  const s = await aimSpot(p, atPair(f, a.from), 30), said = AG.said.length, B = screenOf(onFace(s.s, a.to));
  ptr('pointerdown', s.x, s.y); try { await frame(); await dragThrough([[s.x, s.y], B]); } finally { ptr('pointerup', PT.x, PT.y); } await frames(2);
  if (!SB.chop || SB.chop.stage !== 'chop') no(saidSince(said) || 'No recess was marked.');
  const c = SB.chop, r = { ua: Math.min(a.from[0], a.to[0]), ub: Math.max(a.from[0], a.to[0]), va: Math.min(a.from[1], a.to[1]), vb: Math.max(a.from[1], a.to[1]) }, sz = s.s.b.getSize(V3(0, 0, 0)), k = PAIR[f].map(n => n === 'from_left_cm' ? sz.x : n === 'from_front_cm' ? sz.z : sz.y);
  let hold = null; for (const ab of [[r.ua - 0.6, (r.va + r.vb) / 2], [r.ub + 0.6, (r.va + r.vb) / 2], [(r.ua + r.ub) / 2, r.va - 0.6], [(r.ua + r.ub) / 2, r.vb + 0.6]]) if (ab[0] > 0.1 && ab[0] < k[0] - 0.1 && ab[1] > 0.1 && ab[1] < k[1] - 0.1) { hold = ab; break; }   /* struck with the hand beside the recess, on wood that stays */
  const H = screenOf(onFace(s.s, hold || [(r.ua + r.ub) / 2, (r.va + r.vb) / 2])), T0 = performance.now();
  ptr('pointermove', H[0], H[1]); await frame(); ptr('pointerdown', H[0], H[1]);
  try { while (SB.chop === c && performance.now() - T0 < 60000 && !(signal && signal.aborted)) { await frame(); if (!sbPick()) { ptr('pointermove', PT.x + 3, PT.y); } } } finally { ptr('pointerup', PT.x, PT.y); }
  if (SB.chop === c) key('escape'); await frames(2);      /* left at the depth it reached */
  const q = p.gone ? SB.sel || SB.pieces[SB.pieces.length - 1] : p; return (saidSince(said) || 'Chopped.') + (q !== p ? '\nPart ' + p.id + ' is now part ' + q.id + '.' : '') + '\n' + json(partInfo(q));
}

/* ---------- the fret saws: a ready shape in a box, or a line drawn by hand, sawn right through */
async function fret(a, signal) {
  await readyToWork(); const t = await inHand(a, t => t.kind === 'fret', 'Give tool "coping" (reaches 12 cm in from an edge), "mawashi" (no frame, reaches anywhere) or "gangsi" (8.5 cm).'), p = partOf(a.part), f = 'top';
  const shape = a.shape || 'free', si = FSHAPES.findIndex(x => x[0] === shape); if (si < 0) no('shape has to be one of ' + FSHAPES.map(x => x[0]).join(', ') + '.');
  if (SB.fret) { SB.fret = null; meter(null); }
  for (let n = 0; n < FSHAPES.length && SB.fshape !== si; n++) key('c'); if (SB.fshape !== si) no('The shape could not be chosen.');
  if (!!a.keep_offcut !== !!SB.offcut) { SB.offcut = !SB.offcut; renderOpts(); }      /* the Keep / Scrap what falls out button */
  const pts = shape === 'free' ? a.path : [a.from, a.to]; if (!Array.isArray(pts) || pts.length < 2 || pts.some(q => !Array.isArray(q) || q.length !== 2)) no(shape === 'free' ? 'Give path: the line to saw along, as points [from_left_cm, from_front_cm] on the top face; it must start on the wood, and run out over an edge at both ends or close on itself.' : 'Give from and to: two opposite corners of the box the shape fills, each [from_left_cm, from_front_cm] on the top face.');
  const s = await aimSpot(p, atPair(f, pts[0]), Math.max(40, p.box.getSize(V3(0, 0, 0)).length() * 1.1)), said = AG.said.length, scr = pts.map(q => screenOf(onFace(s.s, q)));
  ptr('pointerdown', s.x, s.y); try { await frame(); await dragThrough(scr); } finally { ptr('pointerup', PT.x, PT.y); } await frames(3);
  const F = SB.fret; if (!F || F.stage !== 'saw') no(saidSince(said) || 'No line was marked to saw along.');
  await frames(2); if (F.need || F.wait) { const why = saidSince(said) || F.wait || 'The saw cannot start.'; key('escape'); await frames(1); no(why + (F.wait ? ' (Lift it 8 cm or more and hold it in the air with kerf_nudge_part, or slide it over the edge of the bench, then call again.)' : '')); }
  const was = SB.pieces.map(q => q.id), cx = window.innerWidth / 2, cy = window.innerHeight / 2, T0 = performance.now(); let y = cy, dir = -1;
  ptr('pointermove', cx, cy); await frame(); ptr('pointerdown', cx, cy);
  try { while (SB.fret === F && performance.now() - T0 < 120000 && !(signal && signal.aborted)) { y += dir * 10; if (Math.abs(y - cy) >= 100) dir = -dir; ptr('pointermove', cx, y); await frame(); } } finally { ptr('pointerup', PT.x, PT.y); }
  await frames(2); const words = saidSince(said); if (SB.fret === F) { key('escape'); no((words ? words + ' ' : '') + 'It was not sawn round in two minutes, and is left unsawn.'); }
  const made = (p.gone ? [] : [p]).concat(SB.pieces.filter(q => !was.includes(q.id)));      /* the board itself, if it kept its number, and what came away */
  return (words || 'Sawn out.') + '\nThe parts now: ' + (made.length ? made.map(q => 'part ' + q.id + ' (' + r2(q.L) + ' cm long)').join(', ') : 'part ' + p.id) + '.\n' + json(made.map(partInfo));
}

/* ---------- finishes, paint and carving, words cut in */
async function finish(a) {
  await readyToWork(); await inHand(a, t => t.kind === 'brush', 'Give tool "brush".'); const p = partOf(a.part); if (!FINS[a.finish]) no('finish has to be one of ' + Object.keys(FINS).join(', ') + '.');
  SB.fin = a.finish; if (!!a.one_face !== !!SB.face) key('c'); renderOpts();      /* the finish chips; C: one face or the whole part */
  const s = await anySpot(p, a), said = AG.said.length; await click(s.x, s.y, !!a.whole_piece); await frames(2);
  return (saidSince(said) ? saidSince(said) + '\n' : '') + FINS[a.finish][0] + ' on ' + (a.one_face ? 'the ' + s.s.f + ' face of part ' + p.id : a.whole_piece ? 'the whole piece part ' + p.id + ' is in (' + groupOf(p).map(q => q.id).join(', ') + ')' : 'part ' + p.id) + '.';
}
async function draw(a) {
  await readyToWork(); const t = await inHand(a, t => t.kind === 'paint' || t.kind === 'carve', 'Give a brush ("flat", "roundb", "liner", "maobi", "hake") or a carving tool ("vtool", "maruto", "kedao", "pyro").'), p = partOf(a.part), f = a.face || 'top';
  if (a.size_mm != null) { const i = t.sizes.findIndex(z => Math.abs(z - Number(a.size_mm) / 10) < 1e-3); if (i < 0) no('The ' + t.name.toLowerCase() + ' comes in ' + t.sizes.map(z => r2(z * 10)).join(', ') + ' mm.'); for (let n = 0; n < 6 && sizeI(t) !== i; n++) key(sizeI(t) < i ? ']' : '['); }
  if (a.color) { if (!/^#[0-9a-f]{6}$/i.test(a.color)) no('color is #rrggbb.'); SB.col = a.color.toLowerCase(); renderOpts(); }      /* a swatch, or the colour mixer */
  const path = a.path; if (!Array.isArray(path) || path.length < 2) no('Give path: at least two points on the face, each [a, b] in cm (' + PAIR[f] + ').');
  const s = await aimSpot(p, atPair(f, path[0]), 34), said = AG.said.length, scr = path.map(q => screenOf(onFace(s.s, q)));
  ptr('pointerdown', s.x, s.y); try { await frame(); await dragThrough(scr); } finally { ptr('pointerup', PT.x, PT.y); } await frames(2);
  const words = saidSince(said); if (words && /can't|cannot/.test(words)) no(words);
  return (t.kind === 'paint' ? 'Painted' : t.id === 'pyro' ? 'Burnt' : 'Carved') + ' a line of ' + path.length + ' points on the ' + f + ' of part ' + p.id + ' with the ' + t.name.toLowerCase() + ' (' + r2(t.sizes[sizeI(t)] * 10) + ' mm' + (t.kind === 'paint' ? ', ' + SB.col : '') + ').' + (words ? '\nThe game said: ' + words : '');
}
async function letters(a) {
  await readyToWork(); const t = await inHand(a, t => t.kind === 'letters', 'Give tool "letters".'), p = partOf(a.part); const text = String(a.text || '').slice(0, 60); if (!text.trim()) no('Give the words, text.');
  if (a.height_mm != null) { const i = t.sizes.findIndex(z => Math.abs(z - Number(a.height_mm) / 10) < 1e-3); if (i < 0) no('Letters come ' + t.sizes.map(z => r2(z * 10)).join(', ') + ' mm high.'); for (let n = 0; n < 8 && sizeI(t) !== i; n++) key(sizeI(t) < i ? ']' : '['); }
  SB.text = text; renderOpts();      /* typed into the box */
  const s = await aimSpot(p, a, 34), said = AG.said.length; await click(s.x, s.y); await frames(2); const words = saidSince(said); if (words) no(words);
  return 'Cut "' + text + '" into the ' + s.s.f + ' of part ' + p.id + ', ' + r2(t.sizes[sizeI(t)] * 10) + ' mm high, centred on the spot.';
}

/* ---------- sanding, planing, the spokeshave and the rasp: strokes rubbed over a spot */
async function rub(a, signal) {
  await readyToWork(); const t = await inHand(a, t => ['sand', 'plane', 'shave', 'rasp'].includes(t.kind), 'Give tool "block" (sanding), a plane ("no4", "kanna", "baozi"), a spokeshave ("shave", "nankin") or a rasp ("rasp", "kiridashi", "mucuo", "drawknife").'), p = partOf(a.part);
  const n = clamp(Math.round(Number(a.strokes) || 10), 1, 80), s = await aimSpot(p, a, 34), said = AG.said.length, before = partInfo(p);
  const L = V3(1, 0, 0).applyQuaternion(p.mesh.quaternion), d = a.direction === 'across' ? V3(0, 1, 0).cross(L).normalize() : L, A = screenOf(s.s.w), B = screenOf(s.s.w.clone().addScaledVector(d, 4)), len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len;
  const reach = Math.min(90, len * 1.5);
  ptr('pointerdown', s.x, s.y); try { await frame(); for (let i = 0; i < n && !(signal && signal.aborted); i++) await dragThrough([[PT.x, PT.y], [s.x + ux * reach, s.y + uy * reach], [s.x - ux * reach, s.y - uy * reach], [s.x, s.y]]); } finally { ptr('pointerup', PT.x, PT.y); }
  await frames(2); const q = p.gone ? SB.sel : p, words = saidSince(said);
  return 'Rubbed ' + n + ' strokes ' + (a.direction === 'across' ? 'across' : 'along') + ' the ' + s.s.f + ' of part ' + p.id + ' with the ' + t.name.toLowerCase() + '.' + (words ? '\nThe game said: ' + words : '') + '\nBefore: ' + json(before) + '\nAfter: ' + json(q ? partInfo(q) : null);
}

const PATHP = d => ({ type: 'array', items: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 }, description: d });
KMCP.register([
  { name: 'kerf_chisel',
    description: 'With a chisel ("chisel" 2 mm a blow, "nomi" 4 mm, "zao" 3 mm): drags out a rectangle on a flat face, from one corner to the opposite (from, to: [a, b] in cm on the face; on the top [from_left_cm, from_front_cm], on the front or back [from_left_cm, from_bottom_cm], on the left or right [from_front_cm, from_bottom_cm]), then strikes until it is chopped down to depth_mm (or right through). A rectangle run out over an edge makes a notch or a housing; inside the face, a mortise. dovetail true makes it narrow at its mouth. Says the size and depth chopped.',
    inputSchema: { type: 'object', properties: { part: PARTP, face: SPOTP.face, from: PATHP('One corner, [a, b] in cm.'), to: PATHP('The opposite corner.'), depth_mm: { type: 'number' }, through: { type: 'boolean' }, dovetail: { type: 'boolean' }, tool: TOOLP('"chisel", "nomi" or "zao".') }, required: ['part', 'from', 'to'] },
    run: chisel },
  { name: 'kerf_fret_cut',
    description: 'With a fret saw ("coping", "mawashi", "gangsi"): marks an outline on the top face of a part and saws round it right through. shape "free": a line through the points of path ([from_left_cm, from_front_cm] each), starting on the wood; it either runs out over the edge at both ends (cutting off what lies beyond it: the sloped top of a gable end, a curve on an end) or closes on itself (an opening, which needs a hole drilled right through inside it first, for the blade). Other shapes ("rect", "circle", "arch", "ogive", "diamond") fill the box from one corner to the other (from, to). The blade comes out under the board and wants 8 cm of air under the line: hold the part up 8 cm or more above the bench and anything on it (kerf_nudge_part), or slide it over the bench\'s edge first; the game says when it cannot. The coping saw\'s frame reaches 12 cm in from an edge, the wire saw 8.5, the mawashibiki anywhere. keep_offcut keeps what falls out as a part.',
    inputSchema: { type: 'object', properties: { part: PARTP, shape: { type: 'string', enum: FSHAPES.map(x => x[0]) }, path: PATHP('shape free: the line, as points [from_left_cm, from_front_cm] on the top face.'), from: { type: 'array', items: { type: 'number' } }, to: { type: 'array', items: { type: 'number' } }, keep_offcut: { type: 'boolean' }, tool: TOOLP('"coping", "mawashi" or "gangsi".') }, required: ['part'] },
    run: fret },
  { name: 'kerf_finish',
    description: 'With the finishing brush: puts a finish on a part, on one face of it (one_face, at the spot), or on the whole joined piece (whole_piece, as Shift-click). Finishes: ' + Object.keys(FINS).map(k => k + ' (' + FINS[k][0] + ')').join(', ') + '.',
    inputSchema: { type: 'object', properties: Object.assign({ part: PARTP, finish: { type: 'string', enum: Object.keys(FINS) }, one_face: { type: 'boolean' }, whole_piece: { type: 'boolean' } }, SPOTP, { tool: TOOLP('"brush".') }), required: ['part', 'finish'] },
    run: finish },
  { name: 'kerf_draw',
    description: 'Paints, carves or burns a line on a face of a part: the pointer is drawn through the points of path with the button held. Brushes ("flat", "roundb", "liner", "maobi", "hake") paint in color; gouges ("vtool", "maruto", "kedao") carve a groove; "pyro" burns a line. size_mm picks the width. On the wood\'s own faces only: not on a surface left by a saw or a chisel (the game says so).',
    inputSchema: { type: 'object', properties: { part: PARTP, face: SPOTP.face, path: PATHP('Points on the face, [a, b] in cm: on the top [from_left_cm, from_front_cm], on the front or back [from_left_cm, from_bottom_cm], on the left or right [from_front_cm, from_bottom_cm].'), size_mm: { type: 'number' }, color: { type: 'string', description: '#rrggbb, for paint.' }, tool: TOOLP('a brush, a gouge or "pyro".') }, required: ['part', 'path'] },
    run: draw },
  { name: 'kerf_inscribe',
    description: 'With "letters": cuts a line of words into a face, centred on the spot and running along the part. height_mm picks the size; the game says when the words do not fit there.',
    inputSchema: { type: 'object', properties: Object.assign({ part: PARTP, text: { type: 'string' }, height_mm: { type: 'number' } }, SPOTP, { tool: TOOLP('"letters".') }), required: ['part', 'text'] },
    run: letters },
  { name: 'kerf_rub',
    description: 'Rubs a tool back and forth over a spot for a number of strokes, along the part or across it: the sanding block smooths a face and takes pencil and paint off; a plane ("no4", "kanna", "baozi") takes a shaving off the face or edge it is on with each full pass (0.5 or 1 mm); a spokeshave rounds the long corner nearest the spot; a rasp, the kiridashi or the file takes a flat off the corner nearest the spot. A plane works only on a loose part. Returns the part before and after.',
    inputSchema: { type: 'object', properties: Object.assign({ part: PARTP }, SPOTP, { strokes: { type: 'number', description: '1 to 80. Default 10.' }, direction: { type: 'string', enum: ['along', 'across'] }, tool: TOOLP('"block", a plane, a spokeshave or a rasp.') }), required: ['part'] },
    run: rub }]);
}
