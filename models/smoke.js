// every tool: pick it, bring it over a board, press, drag, release; then a real saw cut and a real hole. Returns what happened.
async (page) => {
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 160))); page.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  await page.setViewportSize({ width: 1400, height: 860 });
  await page.goto('http://localhost:8765/index.html#lesson');
  await page.evaluate(async () => { localStorage.clear(); for (const d of await indexedDB.databases()) indexedDB.deleteDatabase(d.name); });
  await page.goto('http://localhost:8765/index.html?smoke#lesson');
  await page.waitForFunction(() => window.__shop && window.__shop.models && window.__shop.models.ready, null, { timeout: 30000 });
  const out = {};
  out.start = await page.evaluate(() => { const s = window.__shop; s.openWorkshop(null); const st = s.STOCKBY.b15; const p = s.spawn(st, 60); s.settleAll && s.settleAll(); return { tools: Object.keys(s.tools).length, empty: s.TOOLS.filter(t => t.id !== 'hand' && !(s.tools[t.m] && (s.tools[t.m].children.length > (s.tools[t.m].userData.bit ? 1 : 0)))).map(t => t.id), thumbs: Object.keys(s.SB.timg).length, pieces: s.SB.pieces.length }; });
  await page.waitForTimeout(1500);
  const at = async (lx, ly, lz) => page.evaluate(([lx, ly, lz]) => { const s = window.__shop, p = s.SB.pieces[0]; return s.pscr(p.id, lx, ly, lz); }, [lx, ly, lz]);
  const ids = await page.evaluate(() => window.__shop.TOOLS.map(t => t.id));
  const seen = [];
  for (const id of ids) {
    await page.evaluate(id => { const s = window.__shop; s.setTool(id); const p = s.SB.pieces[0]; s.cam.t.copy(p.mesh.position); s.cam.pan.set(0, 0, 0); s.cam.d = 90; s.cam.pol = 0.8; s.cam.az = 0.3; s.cam.fast = 2; }, id);
    await page.waitForTimeout(260);
    const hy = await page.evaluate(() => window.__shop.SB.pieces[0].hy);
    const [x, y] = await at(3, hy, 1);
    await page.mouse.move(x, y); await page.waitForTimeout(120);
    const vis = await page.evaluate(id => { const s = window.__shop, g = s.tools[s.TB[id].m]; return id === 'hand' ? true : !!(g && g.visible) || (id === 'rule'); }, id);
    if (!vis) seen.push(id + ':hidden');
    if (!['panel', 'ryoba', 'dozuki', 'frame', 'coping', 'mawashi', 'gangsi', 'cordless', 'brace', 'kiri', 'wuzuan', 'glue', 'hand', 'letters', 'chisel', 'nomi', 'zao', 'hammer', 'genno', 'zhuding', 'brush', 'no4', 'kanna', 'baozi'].includes(id)) {
      await page.mouse.down(); await page.mouse.move(x + 30, y + 6, { steps: 4 }); await page.mouse.move(x - 20, y - 4, { steps: 4 }); await page.mouse.up(); }
    await page.keyboard.press(']'); await page.keyboard.press('['); await page.keyboard.press('Escape');
    await page.waitForTimeout(60);
  }
  out.hidden = seen;
  // a real cut with the hand saw: click on the board, then stroke until it parts
  await page.evaluate(() => { const s = window.__shop; s.setTool('panel'); s.SB.line = 'across'; });      // across: the view the tools before left may look along the board, and the saw would take that line
  let [x, y] = await at(-8, await page.evaluate(() => window.__shop.SB.pieces[0].hy), 0);
  await page.mouse.move(x, y); await page.waitForTimeout(200); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(150);
  await page.mouse.down();
  for (let k = 0; k < 140; k++) { await page.mouse.move(x, y + (k % 2 ? 70 : -70), { steps: 6 }); if (k % 20 === 19) { const n = await page.evaluate(() => window.__shop.SB.pieces.length); if (n > 1) break; } }
  await page.mouse.up(); await page.waitForTimeout(400);
  out.afterSaw = await page.evaluate(() => { const s = window.__shop; return { pieces: s.SB.pieces.length, cutting: !!s.SB.cut, sawPos: s.tools.saw.position.toArray().map(v => +v.toFixed(1)) }; });
  // a real hole with the cordless drill, bit one size down
  await page.evaluate(() => { const s = window.__shop; s.SB.cut = null; s.setTool('cordless'); });
  await page.keyboard.press('[');
  const tgt = await page.evaluate(() => { const s = window.__shop, p = s.SB.pieces[0]; s.cam.t.copy(p.mesh.position); s.cam.fast = 2; return s.pscr(p.id, 0, p.hy, 0); });
  await page.waitForTimeout(400);
  const t2 = await page.evaluate(() => { const s = window.__shop, p = s.SB.pieces[0]; return s.pscr(p.id, 0, p.hy, 0); });
  await page.mouse.move(t2[0], t2[1]); await page.waitForTimeout(250); await page.mouse.down(); await page.waitForTimeout(900); await page.mouse.up(); await page.waitForTimeout(200);
  out.afterDrill = await page.evaluate(() => { const s = window.__shop, p = s.SB.pieces[0], u = s.tools.drill.userData; return { holes: (p.holes || []).length, bitScale: +u.bit.scale.x.toFixed(3), r0: u.r0, bitKids: u.bit.children.length }; });
  out.errors = errs;
  return JSON.stringify(out);
}
