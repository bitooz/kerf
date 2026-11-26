// Kerf · a Dragon-house front built through WebMCP alone: a gable with a 60° point and a round-arched window pointing up, a lattice of sixteen diamonds behind it,
// a 60° roof, a sawtooth shingle strip made once and copied into nine rows a side, and a pair of mirrored dragon-headed bargeboards (the Dragon house's own head) crossing above the ridge, set in three calls.
// Looked at from the front, the side and three-quarters. Every id and place comes from the tools' own replies; the page is read directly only to check the result.
// PW_ARGS=--enable-features=WebMCP node models/run-pw.mjs models/webmcp-dragon.js /tmp/kerf-dragon.json [page url]      pictures: /tmp/kerf-shots/dragon-*.jpg
async (page) => {
  const url = globalThis.ARG || 'http://127.0.0.1:8765/index.html', out = '/tmp/kerf-shots/dragon-', errs = [], r = { calls: [], fail: null, checks: {} };
  if (/bekr\.uz|filo\.im/.test(url)) await page.route('**/api/bench**', rt => rt.abort());
  page.on('pageerror', e => errs.push(String(e).slice(0, 300))); page.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/bench|ERR_FAILED|PUT|501/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(url);
  await page.waitForFunction(() => document.modelContext && window.__shop && window.__shop.models && window.__shop.models.ready, null, { timeout: 90000 });
  const T0 = Date.now();
  const call = async (name, input) => { const t0 = Date.now(); const text = await page.evaluate(async ([name, input]) => { const mc = document.modelContext, t = (await mc.getTools()).find(x => x.name === name); if (!t) return 'NO TOOL ' + name; return await mc.executeTool(t, input); }, [name, input]);
    r.calls.push({ name, input, ms: Date.now() - t0, text: text.length > 700 ? text.slice(0, 700) + ' …' : text }); return text; };
  const must = async (name, input) => { const t = await call(name, input); if (/^Not done|^NO TOOL/.test(t)) throw new Error(name + ' ' + JSON.stringify(input).slice(0, 300) + ': ' + t.slice(0, 600)); return t; };
  const info = t => JSON.parse(t.slice(t.indexOf('\n[') >= 0 ? t.indexOf('\n[') + 1 : t.indexOf('\n{') + 1));
  const bench = async () => JSON.parse(await call('kerf_read_bench', {}));
  const part = async id => (await bench()).parts.find(p => p.part === id);
  const shot = async (name, input) => { const t = await must('kerf_view', input); const m = t.match(/data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/); if (m) writeFileSync(out + name + '.jpg', Buffer.from(m[1], 'base64')); return t.split('\n')[0]; };
  const take = async stock => JSON.parse((await must('kerf_take_timber', { stock, species: stock === 'b10' ? 'oak' : stock === 'lath' ? 'walnut' : 'pine' })).split('\n').slice(1).join('\n')).part;
  const cut = async (id, cm) => { await must('kerf_mark_line', { part: id, at_cm: cm, tool: 'pencil' }); const t = await must('kerf_saw', { part: id, at_cm: cm, waste: 'right', tool: 'ryoba' });
    const m = t.match(/part (\d+) at the left, ([\d.]+) cm, and part (\d+) at the right/); if (!m) throw new Error('cut reply: ' + t.slice(0, 300)); await must('kerf_scrap', { part: Number(m[3]) }); return Number(m[1]); };
  const kept = t => { const m = t.match(/Kept part (\d+)/); if (!m) throw new Error('no part kept: ' + t.slice(0, 400)); return Number(m[1]); };
  const air = async (id, x, z) => { await must('kerf_nudge_part', { part: id, to_cm: { y: 12 } }); await must('kerf_nudge_part', { part: id, to_cm: { x, z } }); };
  const s60 = Math.sin(Math.PI / 3), nL = [-s60, 0.5, 0], nR = [s60, 0.5, 0];
  try {
    await must('kerf_open_workshop', { plan: 'free' });
    // ---- the gable: 28 cm of an 18 × 200 board, lying flat with its length running left to right; its point will be up, so it is sawn at the right end
    let g = await cut(await take('b20'), 28);
    await must('kerf_drill', { part: g, face: 'top', from_left_cm: 13.5, from_front_cm: 10, bit_mm: 6, through: true, tool: 'kiri' });      // for the window's blade
    await air(g, -14, 0);
    const u0 = 27.95 - 10 * Math.tan(Math.PI / 3), ue = +(u0 - 0.5 * Math.tan(Math.PI / 3)).toFixed(3);      // each slope rises 60°: from the edges at u0 to the point at 27.95, on the middle line
    g = kept(await must('kerf_fret_cut', { part: g, shape: 'free', path: [[ue, -0.5], [27.95, 10], [ue, 20.5]], keep_at: [5, 10], tool: 'coping' }));
    r.archCut = (await must('kerf_fret_cut', { part: g, shape: 'arch', from: [10, 7], to: [17, 13], points: 'right', tool: 'coping' })).split('\n')[0];
    const G = await part(g); r.gable = { id: g, length: G.length_cm, box: G.box_cm };
    const g2 = info(await must('kerf_copy_part', { part: g }))[0].part;      // the back gable, the same
    // ---- the lattice: a slip of 6 mm panel, 9 × 8 cm, pierced with sixteen diamonds
    let lt = await cut(await take('ply'), 9);
    const rip = await must('kerf_saw', { part: lt, way: 'along', at_mm: 80, waste: 'back', tool: 'ryoba' }); const rm = rip.match(/part (\d+)[^.]*?front[^.]*?part (\d+)/) || rip.match(/part (\d+).*?part (\d+)/s);
    { const ps = (await bench()).parts.filter(p => /Panel|ply/i.test(p.what) || p.thickness_mm === 6 && p.length_cm === 9).sort((a, b) => a.box_cm.max[2] - b.box_cm.max[2]); lt = ps[ps.length - 1].part; for (const p of ps.slice(0, -1)) await must('kerf_scrap', { part: p.part }); }
    await air(lt, 40, 0);
    r.latticeHoles = (await must('kerf_drill', { part: lt, face: 'top', from_left_cm: 2.4, from_front_cm: 1.9, bit_mm: 3, through: true, tool: 'kiri', repeat: { count: 4, step_cm: [1.4, 0], rows: 4, row_step_cm: [0, 1.4] } })).split('\n')[0];
    const lat = await must('kerf_fret_cut', { part: lt, shape: 'diamond', from: [1.85, 1.35], to: [2.95, 2.45], tool: 'coping', repeat: { count: 4, step_cm: [1.4, 0], rows: 4, row_step_cm: [0, 1.4] } });
    r.lattice = lat.split('\n')[0]; lt = Number(lat.match(/The work is on part (\d+)/)[1]);
    // ---- the gables stood up, front and back, 20 cm apart, the window's top pointing up; the lattice set behind the front one and glued to it
    const GL = (await part(g)).length_cm;
    r.placeGable = (await must('kerf_place_part', { part: g, at_cm: { x: 0, y: 0, z: 10 }, anchor: { along_cm: -GL / 2 }, length_dir: [0, 1, 0], thickness_dir: [0, 0, 1], let_go: true })).split('\n').slice(0, 2).join(' / ');
    await must('kerf_place_part', { part: g2, at_cm: { x: 0, y: 0, z: -10 }, anchor: { along_cm: -GL / 2 }, length_dir: [0, 1, 0], thickness_dir: [0, 0, 1], let_go: true });
    r.placeLattice = (await must('kerf_place_part', { part: lt, at_cm: { x: 0, y: 13.5, z: 9.1 }, anchor: { up_cm: 0.3 }, length_dir: [0, 1, 0], thickness_dir: [0, 0, 1], approach: 'back' })).split('\n')[0];
    r.latticeGlue = (await must('kerf_glue', { part: lt, face: 'back', tool: 'glue' })).split('\n').join(' / ');
    // ---- the roof: two boards 24 cm long, their underside edges meeting at the gables' point, at 60°
    const apex = (await part(g)).box_cm.max[1]; r.apex = apex;
    let rf = await cut(await take('b20'), 24); const rf2 = info(await must('kerf_copy_part', { part: rf }))[0].part;
    r.roofL = (await must('kerf_place_part', { part: rf, at_cm: { x: 0, y: apex, z: 0 }, anchor: { across_cm: -10, up_cm: -0.9 }, length_dir: [0, 0, 1], thickness_dir: nL })).split('\n')[0];
    r.roofR = (await must('kerf_place_part', { part: rf2, at_cm: { x: 0, y: apex, z: 0 }, anchor: { across_cm: 10, up_cm: -0.9 }, length_dir: [0, 0, 1], thickness_dir: nR })).split('\n')[0];
    // ---- a dragon-headed bargeboard: 39 cm of oak 18 × 150. A band 4.5 cm wide along its back edge, carved with a knot, runs 26 cm, then a neck bends out toward the front edge
    //      and ends in a head: the Dragon house's own outline (09-examples.js), sawn in one line from the left end round the head to the back edge. Its eye is drilled
    const R0 = 6, bend = 50 * Math.PI / 180, E = [5 + R0 * Math.sin(bend), -R0 + R0 * Math.cos(bend)], hf = [Math.cos(bend), -Math.sin(bend)], hu = [Math.sin(bend), Math.cos(bend)], head = [];
    for (let i = 0; i <= 6; i++) { const a = bend * i / 6; head.push([5 + (R0 - 2.25) * Math.sin(a), -R0 + (R0 - 2.25) * Math.cos(a)]); }
    for (const q of [[2, -2.6], [4.5, -2.3], [7.3, -1.7], [7.8, -1], [5.2, -0.6], [4, 0.1], [5.6, 0.6], [8.4, 0.5], [9.3, 1.4], [8.6, 2.2], [6.4, 2.1], [5.2, 3.1], [3.9, 3.2], [0.8, 5], [2.2, 2.9], [0.6, 2.35]]) head.push([E[0] + hf[0] * q[0] + hu[0] * q[1], E[1] + hf[1] * q[0] + hu[1] * q[1]]);
    for (let i = 6; i >= 0; i--) { const a = bend * i / 6; head.push([5 + (R0 + 2.25) * Math.sin(a), -R0 + (R0 + 2.25) * Math.cos(a)]); }
    const onB = q => [+(21 + q[0]).toFixed(3), +(12.75 + q[1]).toFixed(3)], eye = onB([E[0] + hf[0] * 4.7 + hu[0] * 1.85, E[1] + hf[1] * 4.7 + hu[1] * 1.85]);      /* [from_left, from_front] on the board: the band's top on the back edge, the ridge 21 cm in */
    let bb = await cut(await take('b15'), 39);
    for (const ph of [0, Math.PI]) { const one = []; for (let k = 0; k <= 12; k++) { const x = 0.6 + 4.8 * k / 12; one.push([+x.toFixed(2), +(12.75 + 1.25 * Math.sin(x * Math.PI / 2.4 + ph)).toFixed(3)]); }
      r.knot = (await must('kerf_draw', { part: bb, face: 'top', path: one, tool: 'vtool', size_mm: 1.5, repeat: { count: 5, step_cm: [4.8, 0] } })).split('\n')[0]; }      /* one turn of the knot, five times along */
    await air(bb, -19, 0);
    bb = kept(await must('kerf_fret_cut', { part: bb, shape: 'free', path: [[-0.3, 10.5]].concat(head.map(onB), [[26, 15.3]]), keep_at: [5, 13], tool: 'coping' }));
    await must('kerf_drill', { part: bb, face: 'top', from_left_cm: eye[0], from_front_cm: eye[1], bit_mm: 6, through: true, tool: 'kiri' });
    const BL = info(await must('kerf_nudge_part', { part: bb, let_go: true }))[0].box_cm;
    await shot('1-bargeboard', { part: bb, from: 'top', zoom: 1, size: 'large' });
    // ---- the pair, set crossing above the ridge in three calls: its mirror image, then each against the roof's front ends, the band's top edge on the roof's top line
    const ridgeTop = apex + 1.8 / Math.cos(Math.PI / 3), nb = r.calls.length;
    const mc = info(await must('kerf_copy_part', { part: bb, mirror: 'left_right' }))[0], bm = mc.part, BR = mc.box_cm;      /* each taken by the band's top edge at the ridge, 21 cm from the band's end, on its back face, as it lies flat (boxes from the replies) */
    r.bargeL = (await must('kerf_place_part', { part: bb, at_cm: { x: 0, y: ridgeTop, z: 12 }, anchor: { now_cm: { x: BL.min[0] + 21, y: BL.min[1], z: BL.min[2] } }, length_dir: [0.5, s60, 0], thickness_dir: [0, 0, 1], approach: 'front' })).split('\n')[0];
    r.bargeR = (await must('kerf_place_part', { part: bm, at_cm: { x: 0, y: ridgeTop, z: 13.8 }, anchor: { now_cm: { x: BR.max[0] - 21, y: BR.min[1], z: BR.min[2] } }, length_dir: [0.5, -s60, 0], thickness_dir: [0, 0, 1], approach: 'front' })).split('\n')[0];
    r.checks.bargeboardCalls = r.calls.length - nb;
    { const b = await bench(), L = b.parts.find(p => p.part === bb), R = b.parts.find(p => p.part === bm), eL = L.holes[0].centre_cm, eR = R.holes[0].centre_cm; r.checks.eyes = { left: eL, right: eR, mirrorOffMm: Math.round(10 * Math.max(Math.abs(eL[0] + eR[0]), Math.abs(eL[1] - eR[1])) * 100) / 100 }; }
    // ---- a shingle strip: 24 cm of walnut lath, its front edge sawn into teeth in one line, copied into nine rows a side and laid on the roof from the ridge down
    let sh = await cut(await take('lath'), 24); await air(sh, 30, 20);
    const zig = [[-0.2, 0.8]]; for (let x = 0.6, k = 0; x < 24; x += 0.6, k++) zig.push([+x.toFixed(2), k % 2 ? 0.8 : 0]); zig.push([24.2, 0.8]);
    sh = kept(await must('kerf_fret_cut', { part: sh, shape: 'free', path: zig, keep_at: [12, 1.5], tool: 'coping' }));
    await must('kerf_nudge_part', { part: sh, let_go: true });
    await shot('2-shingle', { part: sh, from: 'top', zoom: 1.3, size: 'large' });
    // a placement into wood must stop: brought down from above onto the front gable's middle, it comes to rest on what is in the way
    const spare = info(await must('kerf_copy_part', { part: sh }))[0].part;
    r.blocked = (await must('kerf_place_part', { part: spare, at_cm: { x: 0, y: 20, z: 10 }, length_dir: [1, 0, 0], thickness_dir: [0, 1, 0] })).split('\n')[0];
    r.refused = (await call('kerf_place_part', { part: spare, at_cm: { x: 0, y: 20, z: 10 }, approach: 'none' })).split('\n')[0];
    await must('kerf_scrap', { part: spare });
    const top = (n, d) => [n[0] * 1.8 + d * (n === nL ? -0.5 : 0.5), apex + n[1] * 1.8 - d * s60];      // a point on a slope's top face, d cm down from its ridge edge
    for (let k = 8, i = 0; k >= 0; k--) for (const [n, ld] of [[nL, [0, 0, 1]], [nR, [0, 0, -1]]]) { const [x, y] = top(n, 1.05 + 2.1 * k), last = k === 0 && n === nR;      /* each copy is laid on the roof as soon as it is made, from the eaves up; the strip they are copied from goes last */
      const id = last ? sh : info(await must('kerf_copy_part', { part: sh }))[0].part; i++;
      await must('kerf_place_part', { part: id, at_cm: { x, y, z: 0 }, anchor: { up_cm: -0.3 }, length_dir: ld, thickness_dir: n, approach: 'none' }); }
    // ---- looked at
    r.views = [];
    for (const [n, v] of [['3-front', { from: 'front', elevation_deg: 10, zoom: 0.85 }], ['4-side', { from: 'right', elevation_deg: 16, zoom: 0.85 }], ['5-three-quarter', { from: 'front_left', zoom: 0.85 }], ['6-back-three-quarter', { from: 'back_right', zoom: 0.85 }], ['7-window', { part: g, from: 'front', elevation_deg: 6, zoom: 1.9 }]]) r.views.push(await shot(n, Object.assign({ size: 'large', plan_model: 'hide' }, v)));
    // ---- checks, read from the page: the window's arch points up; the parts are where they were sent
    r.checks.arch = await page.evaluate(id => { const S = window.__shop, p = S.SB.pieces.find(q => q.id === id); if (!p) return 'no gable'; const c = p.cuts.find(k => k.pts && k.arcs && k.arcs.length); if (!c) return 'no arch';
      const UV = [[1, 2], [2, 0], [0, 1]], [iu, iv] = UV[c.ax], W = c.pts.map(q => { const l = [0, 0, 0]; l[c.ax] = 0; l[iu] = q[0]; l[iv] = q[1]; return p.mesh.localToWorld(new (S.camera.position.constructor)(l[0], l[1], l[2])); });
      const ys = W.map(w => w.y), xs = W.map(w => w.x), top = W[ys.indexOf(Math.max(...ys))], lo = Math.min(...ys), base = W.filter(w => w.y < lo + 0.01).length, cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      return { topX: +top.x.toFixed(2), centreX: +cx.toFixed(2), topY: +top.y.toFixed(2), baseY: +lo.toFixed(2), pointsOnBase: base, up: Math.abs(top.x - cx) < 0.3 && base >= 2 }; }, g);
    // ---- a row of holes is one step for undo
    { const b6 = await take('b6'); await must('kerf_drill', { part: b6, face: 'top', from_left_cm: 10, from_front_cm: 3, bit_mm: 6, through: true, tool: 'kiri', repeat: { count: 3, step_cm: [2, 0] } });
      await must('kerf_undo', {}); const after = (await bench()).parts.filter(p => p.width_mm === 60); r.checks.undoRow = { holesAfterOneUndo: after.map(p => (p.holes || []).length) }; }
    const b = await bench(); r.pieces = b.pieces; r.final = b.parts.map(p => ({ part: p.part, what: p.what, len: p.length_cm, box: p.box_cm, lies: p.lies }));
  } catch (e) { r.fail = String(e.message || e).slice(0, 1500); }
  r.seconds = Math.round((Date.now() - T0) / 1000); r.errors = errs; return r;
}
