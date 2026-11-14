// Kerf · the whole stool lesson, played by a script with the mouse and the keys a player uses: mark and saw the seat, mark and saw four legs,
// sand, mark and drill four sockets, glue, choose a finish, the test, the report. Run with Playwright against a local copy of the game
// (a static server in public/ on port 8765): this file is one function that takes the page. It returns what the report said and any script error,
// and leaves pictures of each stage in /tmp/kerf-shots/lesson/.
async (page) => {
  const out = '/tmp/kerf-shots/lesson', errs = [], log = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200))); page.on('console', m => { if (m.type() === 'error' && !/favicon|404|501/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  const cdp = await page.context().newCDPSession(page); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await page.setViewportSize({ width: 1400, height: 860 });
  await page.goto('http://localhost:8765/index.html#lesson');
  await page.evaluate(async () => { localStorage.clear(); for (const d of await indexedDB.databases()) indexedDB.deleteDatabase(d.name); });
  await page.goto('http://localhost:8765/index.html?play#lesson');
  await page.waitForFunction(() => window.__shop && window.__shop.models && window.__shop.models.ready, null, { timeout: 30000 });
  const shot = name => page.screenshot({ path: out + '/' + name + '.jpg', type: 'jpeg', quality: 88 });
  const mode = () => page.evaluate(() => window.__shop.S.mode);
  const until = async (m, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await mode() === m) return true; await page.waitForTimeout(100); } throw new Error('never reached "' + m + '", stuck in "' + await mode() + '"'); };
  const at = (x, y, z) => page.evaluate(([x, y, z]) => { const p = new THREE.Vector3(x, y, z).project(window.__shop.camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; }, [x, y, z]);
  const tool = name => page.evaluate(n => { const g = window.__shop.tools[n]; return { at: g.position.toArray().map(v => +v.toFixed(1)), meshes: g.children.length }; }, name);
  const K = await page.evaluate(() => { const s = window.__shop; return { X0: s.X0, MAT: s.MAT, PLAN: s.PLAN }; });

  await page.evaluate(() => document.querySelector('#woods button').click());            // pine
  // ---- mark and saw: the seat, then four legs
  const sawOff = async (plan, name) => {
    await until('mark'); await page.waitForTimeout(1400);                                   // the timber slides in and the view settles
    const top = await page.evaluate(() => window.__shop.S.work.top);
    let p = await at(K.X0 + plan, top, 0); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(300);
    if (name === 'seat') { log.push('pencil while marking ' + JSON.stringify(await tool('pencil'))); await shot('01-marking-with-the-pencil'); }
    await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(200);
    await page.keyboard.press('Space'); await until('place'); await page.waitForTimeout(300);
    p = await at(K.X0 + plan + 0.1, top, 0); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(350);     // the kerf on the waste side of the line
    await page.mouse.down(); await page.mouse.up(); await until('cut'); await page.waitForTimeout(150);
    await page.mouse.down();
    for (let k = 0; k < 2000 && await mode() === 'cut'; k++) {                              // long strokes, well under the speed at which the blade binds
      const a = k % 2 ? 98 : -98; for (let j = 1; j <= 14; j++) { await page.mouse.move(p[0], p[1] + a - 2 * a * j / 14); await page.waitForTimeout(11); }
      if (name === 'seat' && k === 6) { log.push('saw while cutting ' + JSON.stringify(await tool('saw'))); await shot('02-sawing-the-seat'); }
    }
    await page.mouse.up();
  };
  await sawOff(K.PLAN.seat, 'seat');
  for (let i = 0; i < 4; i++) { await sawOff(K.PLAN.leg, 'leg' + i); if (i === 0) await shot('03-first-leg-sawn'); }
  // ---- sand
  await until('sand', 20000); await page.waitForTimeout(1200);
  const seat = await page.evaluate(() => { const s = window.__shop.S.seat; return { cx: s.cx, cz: s.cz, len: s.len }; }), top = K.MAT + K.PLAN.seatT;
  let p = await at(seat.cx, top, seat.cz); await page.mouse.move(p[0], p[1]); await page.mouse.down();
  for (let pass = 0; pass < 6 && await page.evaluate(() => window.__shop.S.res.sand || 0) < 0.97; pass++)
    for (let u = -0.48; u <= 0.48; u += 0.08) for (const v of pass % 2 ? [0.46, -0.46] : [-0.46, 0.46]) {
      p = await at(seat.cx + u * seat.len, top, seat.cz + v * K.PLAN.seatW); await page.mouse.move(p[0], p[1], { steps: 8 });
      if (pass === 0 && Math.abs(u) < 0.01 && v > 0) { log.push('block while sanding ' + JSON.stringify(await tool('block'))); await shot('04-sanding'); } }
  await page.mouse.up(); await page.waitForTimeout(200);
  log.push('sanded ' + Math.round(await page.evaluate(() => window.__shop.S.res.sand) * 100) + '%');
  await page.keyboard.press('Space');
  // ---- mark four sockets
  await until('holes'); await page.waitForTimeout(900);
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [seat.cx + a * (seat.len / 2 - K.PLAN.inset), seat.cz + b * (K.PLAN.seatW / 2 - K.PLAN.inset)]);
  for (const [x, z] of corners) { p = await at(x, top, z); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(250); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(150); }
  await shot('05-sockets-marked');
  await page.keyboard.press('Space');
  // ---- drill them, stopping at 20 mm
  await until('drill'); await page.waitForTimeout(1300);
  for (let i = 0; i < 4; i++) { const [x, z] = corners[i];
    p = await at(x, top, z); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(450); await page.mouse.down();
    for (let k = 0; k < 400; k++) { const d = await page.evaluate(([x, z]) => { const h = window.__shop.S.holes.find(h => h && Math.hypot(h.x - x, h.z - z) < 1.5); return h ? h.depth : 0; }, [x, z]);
      if (i === 0 && d > 1 && !log.some(l => l.startsWith('drill'))) { log.push('drill while boring ' + JSON.stringify(await tool('drill')) + ' bit turned ' + (await page.evaluate(() => window.__shop.tools.drill.userData.bit.rotation.y)).toFixed(1)); await shot('06-drilling'); }
      if (d >= K.PLAN.socket - 0.06) break; await page.waitForTimeout(16); }
    await page.mouse.up(); await page.waitForTimeout(250); }
  log.push('sockets ' + (await page.evaluate(() => window.__shop.S.holes.map(h => h ? (h.through ? 'through' : (h.depth * 10).toFixed(1)) : 'none').join(' / '))) + ' mm');
  await page.keyboard.press('Space');
  // ---- glue in the legs
  await until('glue'); await page.waitForTimeout(1300);
  for (let i = 0; i < 4; i++) { const [x, z] = corners[i]; p = await at(x, top, z); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(200); await page.mouse.down(); await page.mouse.up();
    await page.waitForTimeout(300); await until('glue', 12000); if (i === 1) await shot('07-gluing-the-legs'); }
  await shot('08-all-legs-in');
  await page.keyboard.press('Space');
  // ---- the next morning: a finish, the test, the report
  await until('finish', 12000); await page.waitForTimeout(800);
  await page.click('.choice'); await until('test', 8000); await page.waitForTimeout(1500); await shot('09-the-test');
  await page.waitForFunction(() => !document.getElementById('report').hidden, null, { timeout: 15000 }); await page.waitForTimeout(400); await shot('10-the-report');
  const report = await page.evaluate(() => ({ title: document.getElementById('rgrade').textContent, sub: document.getElementById('rsub').textContent, rows: [...document.querySelectorAll('#rrows tr')].map(tr => [...tr.children].map(td => td.textContent).join(' | ')) }));
  return JSON.stringify({ report, log, errors: errs }, null, 1);
}
