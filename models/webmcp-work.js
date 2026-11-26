// Kerf · every WebMCP tool beyond the birdhouse's, each asked to change the bench and checked that it did: a line along and a rip on it, a cut at 45°, a recess chopped,
// a corner sawn off with the coping saw (held up in the air), a finish, paint, a carved line, words cut in, sanding, a plane's shavings, a nail, the mallet knocking a
// glued part loose, and a sloped joint: a board turned 30° and held on a beam's edge, which glue refuses (they touch on a line) and a nail joins. Ids from replies only.
// PW_ARGS=--enable-features=WebMCP node models/run-pw.mjs models/webmcp-work.js /tmp/kerf-work.json [page url]      pictures: /tmp/kerf-shots/work-*.jpg
async (page) => {
  const url = globalThis.ARG || 'http://127.0.0.1:8765/index.html', out = '/tmp/kerf-shots/work-', errs = [], r = { steps: [] };
  if (/bekr\.uz|filo\.im/.test(url)) await page.route('**/api/bench**', rt => rt.abort());
  page.on('pageerror', e => errs.push(String(e).slice(0, 300)));
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(url);
  await page.waitForFunction(() => document.modelContext && window.__shop && window.__shop.models && window.__shop.models.ready, null, { timeout: 90000 });
  const call = async (name, input) => page.evaluate(async ([name, input]) => { const mc = document.modelContext, t = (await mc.getTools()).find(x => x.name === name); if (!t) return 'NO TOOL ' + name; return await mc.executeTool(t, input); }, [name, input]);
  const step = async (what, name, input, ok) => { let text; try { text = await call(name, input); } catch (e) { text = 'THREW ' + e.message; } const pass = ok ? ok(text) : !/^Not done|^NO TOOL|^THREW/.test(text);
    r.steps.push({ what, pass, name, input, text: text.length > 900 ? text.slice(0, 900) + ' …' : text }); return text; };
  const parts = async () => JSON.parse(await call('kerf_read_bench', {})).parts, part = async id => (await parts()).find(p => p.part === id);
  const shot = async (name, input) => { const t = await call('kerf_view', input); const m = t.match(/data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/); if (m) writeFileSync(out + name + '.jpg', Buffer.from(m[1], 'base64')); };
  const num = (t, re) => { const m = t.match(re); return m ? Number(m[1]) : null; };
  try {
  await call('kerf_open_workshop', { plan: 'free' });
  const take = async (stock, sp) => JSON.parse((await call('kerf_take_timber', { stock, species: sp || 'pine' })).split('\n').slice(1).join('\n')).part;
  // a line along, 60 mm from the front edge, and the ryoba ripping on it
  let b = await take('b15');
  await step('mark a line along at 60 mm', 'kerf_mark_line', { part: b, way: 'along', at_mm: 60, tool: 'pencil' }, t => /along part \d+ at 60 mm from its front edge/.test(t));
  const rip = await step('rip along the line, waste front', 'kerf_saw', { part: b, way: 'along', at_mm: 60, waste: 'front', tool: 'ryoba' }, t => /at the back, 90 mm wide, and part \d+ at the front, 59 mm wide/.test(t));
  const back = num(rip, /part (\d+) at the back/), front = num(rip, /part (\d+) at the front/);
  await step('scrap the narrow strip', 'kerf_scrap', { part: front });
  // a cut at 45° across the 90 mm strip
  await step('saw across at 45°', 'kerf_saw', { part: back, at_cm: 30, angle_deg: 45, tool: 'panel' }, t => /Sawn through/.test(t));
  let ps = await parts(); const ang = ps.find(p => p.ends_angled_deg && p.length_cm < 40); r.angled = ang && ang.ends_angled_deg;
  r.steps.push({ what: 'a piece now has an end at 45°', pass: !!(ang && ang.ends_angled_deg.some(a => Math.abs(Math.abs(a) - 45) < 0.1)), text: JSON.stringify(ang) });
  let long = ps.filter(p => p.width_mm === 90).sort((u, v) => v.length_cm - u.length_cm)[0].part;
  // a recess, 40 × 50 mm and 6 mm deep, chopped with the nomi in the long piece
  const ch = await step('chisel a recess 6 mm deep', 'kerf_chisel', { part: long, face: 'top', from: [15, 2], to: [19, 7], depth_mm: 6, tool: 'nomi' }, t => /50\.0 × 40\.0 mm, 6\.0 mm deep/.test(t));
  long = num(ch, /is now part (\d+)/) || long;      /* chopped, it is a part of its own make again */
  await step('words cut in', 'kerf_inscribe', { part: long, face: 'top', from_left_cm: 30, text: 'KERF', tool: 'letters' });
  await step('a painted line', 'kerf_draw', { part: long, face: 'top', path: [[45, 2], [55, 2], [55, 7]], color: '#2c5d8a', tool: 'flat' });
  await step('a carved line on the front edge', 'kerf_draw', { part: long, face: 'front', path: [[60, 0.5], [70, 1.3]], tool: 'vtool' });
  await step('oil on the whole part', 'kerf_finish', { part: long, finish: 'oil', tool: 'brush' }, t => /Linseed oil/.test(t));
  r.long = await part(long);
  r.steps.push({ what: 'the part reads as recessed, painted or carved, and oiled', pass: !!(r.long.shaped_cuts && r.long.painted_or_carved && r.long.finish === 'oil'), text: JSON.stringify(r.long) });
  await shot('1-chisel-words-paint', { part: long, from: 'top', zoom: 1.4 });
  // sanding and the plane: the plane takes shavings off the top face of a loose board
  const sanded = await step('sand the top', 'kerf_rub', { part: long, face: 'top', from_left_cm: 80, strokes: 12, tool: 'block' });
  let pb = await take('b10');
  const planed = await step('plane the top', 'kerf_rub', { part: pb, face: 'top', strokes: 30, tool: 'no4' }, t => { const m = t.match(/"thickness_mm": ([\d.]+)[\s\S]*After[\s\S]*"thickness_mm": ([\d.]+)/); return !!m && Number(m[2]) < Number(m[1]); });
  pb = num(planed, /After: \{\s*"part": (\d+)/) || pb;
  // the coping saw: the front right corner of a 15 cm square cut off on a slope, with the board held up in the air so the blade has room under it
  let sq = await take('b15'); const cut1 = await call('kerf_saw', { part: sq, at_cm: 15, tool: 'ryoba' }); sq = num(cut1, /part (\d+) at the left/); await call('kerf_scrap', { part: num(cut1, /part (\d+) at the right/) });
  await step('the coping saw refuses on the bench', 'kerf_fret_cut', { part: sq, shape: 'free', path: [[9.8, 14.8], [15.6, 9]], tool: 'coping' }, t => /^Not done: .*bench/.test(t));
  await step('lift it into the air', 'kerf_nudge_part', { part: sq, by_cm: { y: 10 } }, t => /held in the air/.test(t));
  const fr = await step('saw the corner off', 'kerf_fret_cut', { part: sq, shape: 'free', path: [[9.8, 14.8], [15.6, 9]], keep_offcut: true, tool: 'coping' }, t => /Sawn out/.test(t));
  await shot('2-coping', { from: 'top' });
  // nails and the mallet: a board laid on another, nailed down; another glued down and knocked loose
  const base = await take('sq6'); const top1 = await take('b10');
  let bp = await part(base); await step('a board lifted onto the beam', 'kerf_nudge_part', { part: top1, to_cm: { y: bp.box_cm.max[1] + 1, x: bp.box_cm.min[0] + 10, z: bp.box_cm.min[2] - 2 } });
  await step('set down on it', 'kerf_nudge_part', { part: top1, to_cm: { y: bp.box_cm.max[1] }, let_go: true });
  await step('nail it down', 'kerf_nail', { part: top1, face: 'top', from_left_cm: 5, from_front_cm: 5, length_mm: 32, tool: 'hammer' }, t => /Nailed\. 2 parts/.test(t));
  const top2 = await take('b10'); bp = await part(base);
  await step('another board onto the beam', 'kerf_nudge_part', { part: top2, to_cm: { y: bp.box_cm.max[1] + 1, x: bp.box_cm.max[0] - 40, z: bp.box_cm.min[2] - 2 } });
  await step('set down', 'kerf_nudge_part', { part: top2, to_cm: { y: bp.box_cm.max[1] }, let_go: true });
  await step('glue it', 'kerf_glue', { part: top2, tool: 'glue' }, t => /Glued/.test(t));
  await step('the mallet knocks it loose', 'kerf_mallet', { part: top2, tool: 'mallet' }, t => /Knocked loose/.test(t));
  await step('a part of a joined piece cannot be moved alone', 'kerf_move_part', { part: top1, by_cm: { x: 5 } }, t => /^Not done: Only one part of a joined piece/.test(t));
  // a sloped joint: a board held 30° over the beam's edge, set down on it; glue cannot hold on a line, a nail can
  const roof = await take('b15'); const rc = await call('kerf_saw', { part: roof, at_cm: 30, tool: 'ryoba' }); const rp = num(rc, /part (\d+) at the left/); await call('kerf_scrap', { part: num(rc, /part (\d+) at the right/) });
  const beam = await take('sq6'); let bm = await part(beam);
  await step('lift the board', 'kerf_nudge_part', { part: rp, by_cm: { y: 20 } });
  await step('turn it 30° about x, held', 'kerf_turn_part', { part: rp, axis: 'x', degrees: 30 }, t => /Turned 30°/.test(t));
  let rr = await part(rp); bm = await part(beam);
  await step('over the beam', 'kerf_nudge_part', { part: rp, to_cm: { x: bm.box_cm.min[0] + 30, z: (bm.box_cm.min[2] + bm.box_cm.max[2]) / 2 - (rr.box_cm.max[2] - rr.box_cm.min[2]) / 2 + 4 } });
  await step('lowered onto its edge', 'kerf_nudge_part', { part: rp, by_cm: { y: -30 } });
  rr = await part(rp); r.sloped = rr;
  await step('glue refuses a line', 'kerf_glue', { part: rp, tool: 'glue' }, t => /only touch along a line|Nothing is touching/.test(t));
  bm = await part(beam); await step('a nail joins it', 'kerf_nail', { part: rp, face: 'top', from_left_cm: 15, from_front_cm: Math.round((rr.box_cm.max[2] - ((bm.box_cm.min[2] + bm.box_cm.max[2]) / 2 + 1)) * 10) / 10, length_mm: 50, tool: 'hammer' }, t => /Nailed/.test(t));      /* over the beam, a centimetre in front of its middle: square to the sloped face it runs back and down into the beam */
  await shot('3-sloped', { part: rp, from: 'front_right', size: 'large' });
  // undo after a long move puts the part back where it was
  const mv = await take('b10'); const m0 = (await part(mv)).box_cm.min;
  await step('a long drag', 'kerf_move_part', { part: mv, by_cm: { x: -60 } });
  await step('undo it', 'kerf_undo', {}); const back1 = (await parts()).find(p => p.width_mm === 100 && p.length_cm === 120 && Math.abs(p.box_cm.min[0] - m0[0]) < 0.05 && Math.abs(p.box_cm.min[2] - m0[2]) < 0.05), m1 = back1 ? back1.box_cm.min : null;      /* undo sets the bench out again: new numbers */
  r.steps.push({ what: 'undo puts the dragged part back', pass: !!m1, text: JSON.stringify({ before: m0, after: m1 }) });
  // a gable's point from two angled cuts: the second crosses the slanted end the first left
  const gb = await take('b15'); const g1 = await call('kerf_saw', { part: gb, at_cm: 20, angle_deg: 45, tool: 'ryoba' }); const gl = num(g1, /part (\d+) at the left/);
  r.gable = await step('the second angled cut, across the first', 'kerf_saw', { part: gl, at_cm: 12.5, angle_deg: -45, tool: 'ryoba' }, t => true);
  // refusals that come from the game, and from the face asked for
  await step('the bottom face is refused', 'kerf_drill', { part: long, face: 'bottom', bit_mm: 10, depth_mm: 5, tool: 'cordless' }, t => /^Not done: The face that looks down/.test(t));
  await step('a bit wider than the edge is refused', 'kerf_drill', { part: long, face: 'front', from_left_cm: 70, bit_mm: 38, depth_mm: 5, tool: 'cordless' }, t => /^Not done: That bit is 38 mm wide/.test(t));
  } catch (e) { r.fail = String(e.stack || e).slice(0, 600); }
  r.pass = r.steps.filter(s => s.pass).length + ' of ' + r.steps.length; r.errors = errs; return r;
}
