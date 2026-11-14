// Puts the game back into one page, dist/index.html, which is what the Worker serves.
// The stylesheet and the scripts in public/ are written into the page itself, the scripts as one block inside a
// function of their own, so that the page online asks for nothing but itself, three.js and the pack of the tools' models.
// `npm run build`, and wrangler runs it by itself before every deploy.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url)), pub = join(root, 'public');
const read = name => readFileSync(join(pub, name), 'utf8');
let page = read('index.html');

const css = /<link rel="stylesheet" href="(style\.css)">/;
if (!css.test(page)) throw new Error('index.html no longer links style.css');
page = page.replace(css, (_, name) => '<style>\n' + read(name) + '</style>');

const tag = /<script src="(js\/[\w.-]+\.js)"><\/script>\n?/g, names = [...page.matchAll(tag)].map(m => m[1]);
if (!names.length) throw new Error('index.html lists no scripts from js/');
const code = names.map(name => {
  const text = read(name);
  if (text.includes('</script')) throw new Error(name + ' contains </script, which would end the page\'s script early');
  return '/* ' + name + ' */\n' + text.replace(/^'use strict';\n/m, '');
}).join('\n');
let first = true;
page = page.replace(tag, () => { if (!first) return ''; first = false; return '<script>\n(() => {\n\'use strict\';\n' + code + '})();\n</script>\n'; });

// The tools' models are too heavy to sit in the page. They go beside it as one file, dist/assets/toolpack.js, which the Worker's static assets serve.
// The page asks for it by a name that carries its fingerprint, so a browser may keep it for good and still gets the new one after a change.
const pack = readFileSync(join(pub, 'toolpack.js')), mark = "const PACK = 'toolpack.js';";
if (!page.includes(mark)) throw new Error('01b-models.js no longer names the pack the way build.mjs expects');
page = page.replace(mark, "const PACK = 'toolpack.js?v=" + createHash('sha256').update(pack).digest('hex').slice(0, 10) + "';");

mkdirSync(join(root, 'dist', 'assets'), { recursive: true });
writeFileSync(join(root, 'dist', 'index.html'), page);
writeFileSync(join(root, 'dist', 'assets', 'toolpack.js'), pack);
writeFileSync(join(root, 'dist', 'assets', '_headers'), '/toolpack.js\n  Cache-Control: public, max-age=31536000, immutable\n');
console.log('dist/index.html · ' + names.length + ' scripts · ' + Math.round(page.length / 1024) + ' KB · dist/assets/toolpack.js · ' + Math.round(pack.length / 1024) + ' KB');
