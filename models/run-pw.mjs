// Kerf · runs one of the Playwright scripts in models/ (a file that is one `async (page) => {...}` function) from the shell, in headless Chrome,
// and writes what it returns to a file. The scripts are otherwise run through the Playwright MCP tool, which cannot write files.
// node models/run-pw.mjs models/tool-audit.js /tmp/kerf-audit.json [ARG]   (ARG reaches the script as globalThis.ARG; PW_ARGS='--enable-features=WebMCP' adds switches to the browser)
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import { createRequire } from 'module';

const [file, out, arg] = process.argv.slice(2);
const roots = [process.env.PLAYWRIGHT_DIR, ...readdirSync(join(homedir(), '.npm/_npx')).map(d => join(homedir(), '.npm/_npx', d, 'node_modules/playwright'))].filter(d => d && existsSync(d));
if (!roots.length) { console.error('No playwright package found (set PLAYWRIGHT_DIR).'); process.exit(1); }
const { chromium } = createRequire(import.meta.url)(roots[0]);
globalThis.ARG = arg; globalThis.readFileSync = readFileSync; globalThis.writeFileSync = writeFileSync;      // a script may read a file it needs (a bench to load)
const fn = (0, eval)('(' + readFileSync(file, 'utf8') + ')');
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-unsafe-swiftshader', ...(process.env.PW_ARGS || '').split(' ').filter(Boolean)] });      // PW_ARGS: more switches, e.g. --enable-features=WebMCP      // Playwright's headless shell: a plain program, with no window and no Dock icon (the Chrome app, even headless, shows in the Dock)
const page = await (await browser.newContext()).newPage();
try { const r = await fn(page); writeFileSync(out, typeof r === 'string' ? r : JSON.stringify(r, null, 1)); console.log('wrote', out); }
catch (e) { console.error(e); process.exitCode = 1; }
finally { await browser.close(); }
