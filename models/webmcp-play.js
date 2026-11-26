// Kerf · an agent's game through WebMCP alone: from the start screen, the cutting board's plan, a slab pulled from the rack, a pencil line at 40 cm, the hand saw
// on that line, the check against the plan, and the refusals a player gets. Every step is a call to the page's own tools (document.modelContext), nothing else.
// PW_ARGS=--enable-features=WebMCP node models/run-pw.mjs models/webmcp-play.js /tmp/kerf-webmcp.json [page url]      pictures: /tmp/kerf-shots/webmcp-*.jpg
// Without PW_ARGS it checks that the page has no WebMCP and still starts.
async (page) => {
  const url = globalThis.ARG || 'http://127.0.0.1:8765/index.html', out = '/tmp/kerf-shots/webmcp-', errs = [], r = { url, calls: [] };
  if (/kerf\.bekr\.uz|filo\.im|bekr\.uz/.test(url)) await page.route('**/api/bench**', rt => rt.abort());      // nothing kept online from a test
  page.on('pageerror', e => errs.push(String(e).slice(0, 200))); page.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/bench/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(url);
  await page.waitForFunction(() => window.__shop && window.__shop.models && window.__shop.models.ready, null, { timeout: 90000 });
  r.api = await page.evaluate(() => typeof document.modelContext);
  if (r.api === 'undefined') { r.start = await page.evaluate(() => !document.getElementById('start').hidden); r.errors = errs; return r; }
  r.tools = await page.evaluate(async () => (await document.modelContext.getTools()).map(t => t.name));
  const call = async (name, input) => { const t0 = Date.now(); const res = await page.evaluate(async ([name, input]) => { const mc = document.modelContext, t = (await mc.getTools()).find(x => x.name === name); return await mc.executeTool(t, input); }, [name, input]);
    const text = typeof res === 'string' ? res : JSON.stringify(res); r.calls.push({ name, input, ms: Date.now() - t0, text }); return text; };
  const parts = async () => JSON.parse(await call('kerf_read_bench', {})).parts || [];
  await call('kerf_read_bench', {});
  await call('kerf_open_workshop', { plan: 'board' });
  await call('kerf_take_timber', { stock: 'slab', species: 'pine' });
  const slab = (await parts())[0];
  r.refuse = {};
  r.refuse.markWithHand = await call('kerf_mark_line', { part: slab.part, at_cm: 40 });
  await call('kerf_pick_tool', { tool: 'pencil' });
  r.refuse.markOffEnd = await call('kerf_mark_line', { part: slab.part, at_cm: 130 });
  r.refuse.noSuchPart = await call('kerf_mark_line', { part: 999, at_cm: 40 });
  await call('kerf_mark_line', { part: slab.part, at_cm: 40 });
  await page.screenshot({ path: out + '1-marked.jpg', type: 'jpeg', quality: 85 });
  r.refuse.sawWithPencil = await call('kerf_saw', { part: slab.part, at_cm: 40 });
  await call('kerf_pick_tool', { tool: 'panel' });
  await call('kerf_saw', { part: slab.part, at_cm: 40, waste: 'right' });
  await page.waitForTimeout(500); await page.screenshot({ path: out + '2-sawn.jpg', type: 'jpeg', quality: 85 });
  r.after = await parts();
  r.board = r.after.find(p => Math.abs(p.length_cm - 40) < 0.051) || null;
  const off = r.after.find(p => p !== r.board);
  if (off) r.trimNearEnd = await call('kerf_saw', { part: off.part, at_cm: 0.05, waste: 'left' });      // nearer the end than a saw can trim: the game puts the blade where it can, and says so
  await call('kerf_check_plan', {});
  await page.screenshot({ path: out + '3-checked.jpg', type: 'jpeg', quality: 85 });
  await call('kerf_undo', {}); await call('kerf_undo', {});
  r.afterUndo = (await parts()).map(p => p.part + ':' + p.length_cm);
  r.errors = errs;
  return r;
}
