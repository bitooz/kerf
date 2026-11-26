// Kerf · the Birdhouse plan built through WebMCP alone, from rack timber to a glued-up house: cut list sawn on pencil lines, the doorway drilled through and the perch's
// socket 10 mm deep, the walls stood up and set round the floor, the roof lifted on, the perch slid into its socket, everything glued, checked against the plan, and
// looked at from the front, the side and three-quarters. Every id and place comes from the tools' own replies; nothing else in the page is touched.
// PW_ARGS=--enable-features=WebMCP node models/run-pw.mjs models/webmcp-birdhouse.js /tmp/kerf-bird.json [page url]      pictures: /tmp/kerf-shots/bird-*.jpg
async (page) => {
  const url = globalThis.ARG || 'http://127.0.0.1:8765/index.html', out = '/tmp/kerf-shots/bird-', errs = [], r = { calls: [], fail: null };
  if (/bekr\.uz|filo\.im/.test(url)) await page.route('**/api/bench**', rt => rt.abort());
  page.on('pageerror', e => errs.push(String(e).slice(0, 300))); page.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/bench|ERR_FAILED|PUT/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(url);
  await page.waitForFunction(() => document.modelContext && window.__shop && window.__shop.models && window.__shop.models.ready, null, { timeout: 90000 });
  const T0 = Date.now();
  const call = async (name, input) => { const t0 = Date.now(); const text = await page.evaluate(async ([name, input]) => { const mc = document.modelContext, t = (await mc.getTools()).find(x => x.name === name); if (!t) return 'NO TOOL ' + name; return await mc.executeTool(t, input); }, [name, input]);
    r.calls.push({ name, input, ms: Date.now() - t0, text: text.length > 1500 ? text.slice(0, 1500) + ' …' : text }); return text; };
  const must = async (name, input) => { const t = await call(name, input); if (/^Not done|^NO TOOL/.test(t)) throw new Error(name + ' ' + JSON.stringify(input) + ': ' + t); return t; };
  const bench = async () => JSON.parse(await call('kerf_read_bench', {}));
  const shot = async (name, input) => { const t = await must('kerf_view', input); const m = t.match(/data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/); if (m) writeFileSync(out + name + '.jpg', Buffer.from(m[1], 'base64')); return t.split('\n')[0]; };
  try {
    await must('kerf_open_workshop', { plan: 'bird' });
    let b = await bench(); r.model = b.plan.model_parts;
    const take = async (stock) => JSON.parse((await must('kerf_take_timber', { stock, species: 'pine' })).split('\n').slice(1).join('\n')).part;
    const cut = async (part, cm) => {            // a pencil line at cm from the left end, the saw on it with the waste to the right: returns [the piece kept, the rest]
      await must('kerf_mark_line', { part, at_cm: cm, tool: 'pencil' }); const t = await must('kerf_saw', { part, at_cm: cm, waste: 'right', tool: 'ryoba' });
      const m = t.match(/part (\d+) at the left, ([\d.]+) cm, and part (\d+) at the right/); if (!m) throw new Error('cut reply: ' + t); return [Number(m[1]), Number(m[3])]; };
    // the cut list: 15, 22, 22, 15, 15 from one board 18 × 150; 22 from 18 × 200; 6 from a Ø10 dowel
    let rest = await take('b15'); const got = {};
    [got.floor, rest] = await cut(rest, 15); [got.front, rest] = await cut(rest, 22); [got.back, rest] = await cut(rest, 22); [got.left, rest] = await cut(rest, 15); [got.right, rest] = await cut(rest, 15); await must('kerf_scrap', { part: rest });
    rest = await take('b20'); [got.roof, rest] = await cut(rest, 22); await must('kerf_scrap', { part: rest });
    rest = await take('d10'); [got.perch, rest] = await cut(rest, 6); await must('kerf_scrap', { part: rest });
    r.got = got;
    // the doorway, Ø38 right through, 14 cm up the front wall; the perch's socket, Ø10 and 10 mm deep, 6 cm up: drilled while the wall lies flat (its left end will be its foot)
    await must('kerf_drill', { part: got.front, face: 'top', from_left_cm: 14, bit_mm: 38, through: true, tool: 'cordless' });
    await must('kerf_drill', { part: got.front, face: 'top', from_left_cm: 6, bit_mm: 10, depth_mm: 10, tool: 'brace' });
    await shot('1-drilled', { part: got.front, from: 'top', zoom: 1.5 });
    // where the plan's model has each part
    const M = r.model, mb = (L, f) => M.filter(q => q.length_cm === L && f(q)).map(q => q.box_cm);
    const floorB = mb(15, q => q.length_runs === '+x')[0], shortB = mb(15, q => q.length_runs !== '+x').sort((u, v) => u.min[0] - v.min[0]), tallB = mb(22, q => q.length_runs !== '+x').sort((u, v) => v.min[2] - u.min[2]), roofB = mb(22, q => q.length_runs === '+x')[0], perchB = M.find(q => q.length_cm === 6).box_cm;
    r.targets = { floorB, shortB, tallB, roofB, perchB };
    const box = async id => (await bench()).parts.find(p => p.part === id);
    // the floor, flat, where the model has it
    await must('kerf_move_part', { part: got.floor, to_cm: { x: floorB.min[0], z: floorB.min[2] } });
    // the two short walls: stood on end (their length up, their faces left and right), carried up onto the floor at its two ends
    for (const [id, tb] of [[got.left, shortB[0]], [got.right, shortB[1]]]) {
      await must('kerf_turn_part', { part: id, axis: 'z', degrees: 90 });
      await must('kerf_nudge_part', { part: id, to_cm: { y: tb.min[1] + 0.5 } });           // held up, a little over the floor
      await must('kerf_nudge_part', { part: id, to_cm: { x: tb.min[0], z: tb.min[2] } });
      await must('kerf_nudge_part', { part: id, to_cm: { y: tb.min[1] }, let_go: true }); }
    // the tall walls: stood on end, turned to face front and back, and brought in against the floor's edges from the front and from the back
    for (const [id, tb, from] of [[got.front, tallB[0], 6], [got.back, tallB[1], -6]]) {
      await must('kerf_turn_part', { part: id, axis: 'z', degrees: 90 }); await must('kerf_turn_part', { part: id, axis: 'vertical', degrees: 90 });
      let p = await box(id); if (id === got.front && p.holes && p.holes[0].opens_on !== 'front') { await must('kerf_turn_part', { part: id, axis: 'vertical', degrees: 180 }); p = await box(id); }
      await must('kerf_move_part', { part: id, to_cm: { x: tb.min[0], z: tb.min[2] + from } });
      await must('kerf_move_part', { part: id, to_cm: { z: tb.min[2] } }); }
    // the roof: lifted, carried over, set down on the tall walls and let go
    await must('kerf_nudge_part', { part: got.roof, to_cm: { y: roofB.min[1] + 1, x: roofB.min[0], z: roofB.min[2] } });
    await must('kerf_nudge_part', { part: got.roof, to_cm: { y: roofB.min[1] }, let_go: true });
    // the perch: turned to run front to back, lifted to the socket's height, held in front of it, and slid in: it finds its hole
    await must('kerf_turn_part', { part: got.perch, axis: 'vertical', degrees: 90 });
    await must('kerf_nudge_part', { part: got.perch, to_cm: { y: perchB.min[1] } });
    await must('kerf_nudge_part', { part: got.perch, to_cm: { x: perchB.min[0], z: perchB.min[2] + 4 } });
    r.perchIn = await must('kerf_move_part', { part: got.perch, to_cm: { z: perchB.min[2] } });
    await shot('2-dry', { from: 'front_left', plan_model: 'hide' });
    // glue: the floor (to the walls round it), the roof (to the walls under it), the perch (in its socket)
    for (const id of [got.floor, got.roof, got.perch]) await must('kerf_glue', { part: id, tool: 'glue' });
    r.check = await must('kerf_check_plan', {});
    b = await bench(); r.pieces = b.pieces; r.final = b.parts.map(p => ({ part: p.part, length: p.length_cm, box: p.box_cm, holes: p.holes }));
    // each part against the model's box
    const want = { [got.floor]: floorB, [got.left]: shortB[0], [got.right]: shortB[1], [got.front]: tallB[0], [got.back]: tallB[1], [got.roof]: roofB, [got.perch]: perchB };
    r.offBy = b.parts.map(p => ({ part: p.part, mm: Math.round(10 * Math.max(...[0, 1, 2].flatMap(i => [Math.abs(p.box_cm.min[i] - want[p.part].min[i]), Math.abs(p.box_cm.max[i] - want[p.part].max[i])]))) / 1 }));
    r.views = [];
    for (const [n, v] of [['3-front', { from: 'front', plan_model: 'hide', size: 'large' }], ['4-right', { from: 'right', size: 'large' }], ['5-three-quarter', { from: 'front_left', size: 'large' }], ['6-back-right', { from: 'back_right', size: 'large' }], ['7-with-plan-model', { from: 'front_right', plan_model: 'show', size: 'large' }]]) r.views.push(await shot(n, Object.assign({ part: got.floor }, v)));
    // the whole house as one piece: lifted, turned a quarter round, set down again
    const before = (await bench()).parts.map(p => p.box_cm);
    await must('kerf_nudge_part', { part: got.roof, whole_piece: true, by_cm: { y: 5 } });
    await must('kerf_turn_part', { part: got.roof, whole_piece: true, axis: 'vertical', degrees: 90 });
    await must('kerf_nudge_part', { part: got.roof, whole_piece: true, let_go: true });
    b = await bench(); r.wholeAfter = { pieces: b.pieces, floorBox: b.parts.find(p => p.part === got.floor).box_cm, roofBox: b.parts.find(p => p.part === got.roof).box_cm, lowest: Math.min(...b.parts.map(p => p.box_cm.min[1])) };
    await shot('8-turned-whole', { part: got.floor, from: 'front_left' });
  } catch (e) { r.fail = String(e.message || e).slice(0, 1200); }
  r.seconds = Math.round((Date.now() - T0) / 1000); r.errors = errs; return r;
}
