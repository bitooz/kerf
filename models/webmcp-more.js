// Kerf · more of an agent's cuts through WebMCP alone: an oak board turned to lie front to back, marked with the shirabiki and sawn with the ryoba with the waste on
// the left; and a Ø38 dowel marked with the pencil and sawn with the dozuki. The only thing done outside the tools is the turn (R with the Hand, as a player).
// PW_ARGS=--enable-features=WebMCP node models/run-pw.mjs models/webmcp-more.js /tmp/kerf-webmcp-more.json [page url]      pictures: /tmp/kerf-shots/webmcp-more-*.jpg
async (page) => {
  const url = globalThis.ARG || 'http://127.0.0.1:8765/index.html', out = '/tmp/kerf-shots/webmcp-more-', errs = [], r = { calls: [] };
  if (/bekr\.uz|filo\.im/.test(url)) await page.route('**/api/bench**', rt => rt.abort());
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(url);
  await page.waitForFunction(() => window.__shop && window.__shop.models && window.__shop.models.ready, null, { timeout: 90000 });
  const call = async (name, input) => { const res = await page.evaluate(async ([name, input]) => { const mc = document.modelContext, t = (await mc.getTools()).find(x => x.name === name); return await mc.executeTool(t, input); }, [name, input]); r.calls.push({ name, input, text: res }); return res; };
  const parts = async () => JSON.parse(await call('kerf_read_bench', {})).parts;
  await call('kerf_open_workshop', { plan: 'free' });
  const oak = JSON.parse((await call('kerf_take_timber', { stock: 'b6', species: 'oak' })).split('\n').slice(1).join('\n'));
  await page.keyboard.press('r'); await page.waitForTimeout(600);
  r.oakLies = (await parts()).find(p => p.part === oak.part);
  await call('kerf_pick_tool', { tool: 'shirabiki' });
  r.oakMark = await call('kerf_mark_line', { part: oak.part, at_cm: 25.5 });
  await call('kerf_pick_tool', { tool: 'ryoba' });
  r.oakSaw = await call('kerf_saw', { part: oak.part, at_cm: 25.5, waste: 'left' });
  await page.waitForTimeout(400); await page.screenshot({ path: out + '1-oak.jpg', type: 'jpeg', quality: 85 });
  const dw = JSON.parse((await call('kerf_take_timber', { stock: 'd38', species: 'walnut' })).split('\n').slice(1).join('\n'));
  await call('kerf_pick_tool', { tool: 'pencil' });
  r.dowelMark = await call('kerf_mark_line', { part: dw.part, at_cm: 10 });
  await call('kerf_pick_tool', { tool: 'dozuki' });
  r.dowelSaw = await call('kerf_saw', { part: dw.part, at_cm: 10 });
  await page.waitForTimeout(400); await page.screenshot({ path: out + '2-dowel.jpg', type: 'jpeg', quality: 85 });
  r.rack = await page.evaluate(() => { const b = document.querySelector('#tspecies .on'); return b && b.dataset.sp; });      // the rack shows the species last taken, walnut
  r.parts = (await parts()).map(p => p.part + ' ' + p.what + ' ' + p.length_cm + ' cm, ' + p.lies);
  r.errors = errs; return r;
}
