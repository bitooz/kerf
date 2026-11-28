// Kerf · records the frames of the demo video in headless Chrome, one page at a time (the machine it was made on has 8 GB of memory).
// Three takes, each in a browser context of its own so that no bench is carried from one to the next (the video shows them as orbit, agent, lesson):
//   1. lesson  - models/lesson.js plays the stool lesson with the mouse and keys a player uses: pencil, rule, saw, sanding block, drill
//   2. agent   - models/webmcp-dragon.js, a build an AI agent wrote, replays a dragon-house front through the page's WebMCP tools alone; each call is shown as it is made
//   3. orbit   - the camera sweeps across the front of what the agent built (the video opens on it), then the closing card
// Every label is in normal case: the game's stylesheet sets some of its own in capitals, which is turned off while filming.
// Frames come from Chrome's screencast (what the page actually painted), at a rate set per take, into <frames>/<take>/NNNNN.jpg.
// docs/video/make.sh turns them into docs/media/kerf-demo.mp4 and the README's GIF.
//
//   python3 -m http.server 8765 --directory public &          (a static copy of the game; /api is simply missing, which the game allows)
//   node docs/video/record.mjs /path/to/frames [lesson,agent,orbit]
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'fs';
import { homedir } from 'os';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const here = dirname(fileURLToPath(import.meta.url)), repo = join(here, '..', '..');
const [framesDir, onlyArg] = process.argv.slice(2);
if (!framesDir) { console.error('usage: node docs/video/record.mjs <frames dir> [lesson,agent,orbit]'); process.exit(1); }
const only = onlyArg ? onlyArg.split(',') : ['lesson', 'agent', 'orbit'];
const URL0 = process.env.KERF_URL || 'http://localhost:8765/index.html';
const LESSON_S = Number(process.env.LESSON_S || 70);            // how much of the lesson to film; the clip uses its start

const roots = [process.env.PLAYWRIGHT_DIR, ...(existsSync(join(homedir(), '.npm/_npx')) ? readdirSync(join(homedir(), '.npm/_npx')).map(d => join(homedir(), '.npm/_npx', d, 'node_modules/playwright')) : [])].filter(d => d && existsSync(d));
if (!roots.length) { console.error('No playwright package found (set PLAYWRIGHT_DIR).'); process.exit(1); }
const { chromium } = createRequire(import.meta.url)(roots[0]);
const W = 1280, H = 720;

// ---- what is laid over the game while it is filmed: a caption, the list of WebMCP calls, the closing card
const overlay = () => {
  const css = `#rec-cap{position:fixed;left:28px;bottom:26px;z-index:99999;font:600 26px/1.25 "Zilla Slab",Rockwell,Georgia,serif;color:#efe7d3;background:rgba(21,18,15,.82);padding:12px 20px 13px;border-radius:6px;border-left:5px solid #c2452d;max-width:62%;pointer-events:none;transition:opacity .4s}
#rec-cap small{display:block;font:500 16px/1.35 system-ui,sans-serif;color:#cfc6b2;margin-top:4px}
#rec-tick{position:fixed;right:22px;top:22px;z-index:99999;width:420px;font:12.5px/1.45 ui-monospace,Menlo,monospace;color:#e8e0cc;background:rgba(21,18,15,.84);border-radius:6px;padding:10px 14px 12px;pointer-events:none}
#rec-tick b{display:block;font:600 13px system-ui,sans-serif;color:#c9a04a;margin-bottom:6px}
*,*::before,*::after{text-transform:none !important}
#rec-tick div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.55}#rec-tick div:last-child{opacity:1;color:#fff}
#rec-tick i{font-style:normal;color:#9fd0a9}
#rec-end{position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(21,18,15,.78);color:#efe7d3;font:600 64px "Zilla Slab",Rockwell,Georgia,serif;opacity:0;transition:opacity .6s}
#rec-end p{font:500 24px/1.5 system-ui,sans-serif;color:#cfc6b2;margin:14px 0 0;text-align:center}#rec-end em{font-style:normal;color:#c9a04a}`;
  const ensure = () => { if (!document.getElementById('rec-css')) { const s = document.createElement('style'); s.id = 'rec-css'; s.textContent = css; document.head.appendChild(s); } };
  window.__cap = (t, sub) => { ensure(); let d = document.getElementById('rec-cap'); if (!t) { if (d) d.remove(); return; } if (!d) { d = document.createElement('div'); d.id = 'rec-cap'; document.body.appendChild(d); } d.innerHTML = t + (sub ? '<small>' + sub + '</small>' : ''); };
  window.__tickOn = on => { ensure(); let d = document.getElementById('rec-tick'); if (!on) { if (d) d.remove(); return; } if (!d) { d = document.createElement('div'); d.id = 'rec-tick'; d.innerHTML = '<b>WebMCP tool calls</b>'; document.body.appendChild(d); } };
  const brief = v => { const s = JSON.stringify(v); return s.length > 52 ? s.slice(0, 50) + '…}' : s; };
  window.__tickN = 0;
  window.__tick = (name, input) => { window.__tickN++; const d = document.getElementById('rec-tick'); if (!d) return; const r = document.createElement('div'); r.innerHTML = '<i>' + name + '</i> ' + brief(input || {}).replace(/</g, '&lt;'); d.appendChild(r); while (d.children.length > 11) d.children[1].remove(); };
  window.__end = (t, sub) => { ensure(); const d = document.createElement('div'); d.id = 'rec-end'; d.innerHTML = t + '<p>' + sub + '</p>'; document.body.appendChild(d); requestAnimationFrame(() => d.style.opacity = 1); };
  // every WebMCP call the page receives is listed; kerf_view (the agent's own photographs) is not run while filming, so the camera stays put
  const wrap = () => { const mc = document.modelContext || navigator.modelContext; if (!mc || mc.__rec || typeof mc.executeTool !== 'function') return; const ex = mc.executeTool.bind(mc);
    mc.executeTool = async (t, input) => { window.__tick(t.name, input); if (window.__noView && t.name === 'kerf_view') return 'Looked (the picture is skipped while filming).'; return ex(t, input); }; mc.__rec = true; };
  wrap(); document.addEventListener('DOMContentLoaded', wrap); setTimeout(wrap, 500);
  document.addEventListener('DOMContentLoaded', ensure);
};

async function take(browser, name, fps0, body) {
  const dir = join(framesDir, name); mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript(overlay);
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), errs = [];
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)));
  let fps = fps0, last = 0, n = 0; const times = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    const t = metadata.timestamp * 1000; if (!fps || t - last < 1000 / fps - 3) return; last = t;
    writeFileSync(join(dir, String(n++).padStart(5, '0') + '.jpg'), Buffer.from(data, 'base64')); times.push(+(t / 1000).toFixed(3));
  });
  const start = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  // the scripts in models/ size the window and save pictures of their own: here the size stays 1280 x 720 and nothing is written outside the frames
  page.setViewportSize = async () => {}; const shot0 = page.screenshot.bind(page); page.screenshot = o => shot0({ ...o, path: undefined });
  const t0 = Date.now(); let out;
  try { out = await body({ page, start, setFps: f => { fps = f; }, frames: () => n }); }
  catch (e) { out = { error: String(e.message || e).slice(0, 500) }; }
  await cdp.send('Page.stopScreencast').catch(() => {});
  await ctx.close();
  const info = { take: name, frames: n, seconds: (Date.now() - t0) / 1000, times, errs: errs.slice(0, 10), out };
  writeFileSync(join(framesDir, name + '.json'), JSON.stringify(info, null, 1));
  console.log(name, n, 'frames', info.seconds.toFixed(0) + ' s', out && out.error ? 'ERROR ' + out.error : '');
  return info;
}
const load = file => (0, eval)('(' + readFileSync(join(repo, 'models', file), 'utf8') + ')');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-unsafe-swiftshader', '--enable-features=WebMCP'] });
try {
  if (only.includes('lesson')) await take(browser, 'lesson', 30, async ({ page, start }) => {
    const lesson = load('lesson.js');
    page.on('framenavigated', f => { if (f === page.mainFrame()) start().catch(() => {}); });      // the lesson opens the page twice; filming starts again each time
    page.on('load', () => page.evaluate(() => window.__cap('The same bench, by hand', 'The stool lesson: mark against the rule and saw to the line, with the mouse and keys')).catch(() => {}));
    const run = lesson(page).catch(e => ({ error: String(e.message || e).slice(0, 300) }));
    const r = await Promise.race([run, sleep(LESSON_S * 1000).then(() => 'filmed ' + LESSON_S + ' s')]);
    return { lesson: typeof r === 'string' ? r : JSON.stringify(r).slice(0, 400) };
  });
  if (only.includes('agent') || only.includes('orbit')) await take(browser, 'agent', 0, async ({ page, start, setFps, frames }) => {
    const dragon = load('webmcp-dragon.js'); globalThis.ARG = URL0; globalThis.writeFileSync = () => {};
    await page.goto(URL0);
    await page.waitForFunction(() => window.__shop && window.__shop.models && window.__shop.models.ready && (document.modelContext || navigator.modelContext), null, { timeout: 90000 });
    page.goto = async () => {};        // the script's own page.goto: the page is already open, with the overlay in it
    await start();
    // the build starts with the bench seen from the front and a little above
    const aim = () => page.evaluate(() => { const s = window.__shop, c = s.cam; window.__noView = true; c.t.set(0, 12, 0); c.pan.set(0, 0, 0); c.uaz = 0; c.upol = 0; c.d = 200; c.pol = 1.02; c.az = 0.32; c.zoom = 1; });
    let built = { skipped: true };
    if (only.includes('agent')) {
      await aim(); await page.evaluate(() => { window.__cap('How it was built: WebMCP tool calls', 'An AI agent\'s build, replayed call by call: 25 tools for timber, marking, sawing, drilling, fret-cutting, placing and gluing'); window.__tickOn(true); });
      await sleep(1500); setFps(6);
      // the tools work through the game's own view (they point at the wood as a hand would), so the camera goes where they take it
      built = await dragon(page).catch(e => ({ error: String(e.message || e).slice(0, 400) }));
      setFps(0);
      built = { calls: await page.evaluate(() => window.__tickN), fail: built.fail || built.error || null, checks: built.checks };
    }
    if (only.includes('orbit')) {
      // the tool put down, the game's own panels and hints hidden, and the view's offsets from the tools' work cleared: what is left is the bench and what was built
      await page.evaluate(() => { const s = window.__shop; try { s.setTool('hand'); } catch (e) {} window.__tickOn(false);
        const st = document.createElement('style'); st.textContent = 'body > *:not(#c):not([id^="rec-"]){visibility:hidden !important}'; document.head.appendChild(st);
        window.__cap('Kerf: a hand-tool woodworking bench in three.js', 'This dragon-house front is an AI agent\'s build, replayed in ' + window.__tickN + ' WebMCP tool calls');
        const c = s.cam; c.pan.set(0, 0, 0); c.uaz = 0; c.upol = 0; c.zoom = 1; c.t.set(0, 25, 0); c.d = 90; c.pol = 1.2; c.az = -0.95; });
      await sleep(3000); setFps(30);
      // once across the front, from one three-quarter view to the other; the angle moves a step a frame, so a pause in the page only pauses the turn
      const N = 270, a0 = -0.95, a1 = 0.95;
      for (let i = 0; i <= N; i++) { await page.evaluate(a => { window.__shop.cam.az = a; }, a0 + (a1 - a0) * (0.5 - 0.5 * Math.cos(Math.PI * i / N))); await sleep(33); }
      await page.evaluate(() => { window.__cap(''); window.__end('Kerf', '<em>kerf.bekr.uz</em> · three.js · WebMCP · MIT'); });
      await sleep(3500); setFps(0);
    }
    return { built, frames: frames() };
  });
} finally { await browser.close(); }
