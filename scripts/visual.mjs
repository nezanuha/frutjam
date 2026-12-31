/**
 * What a change does to how Frutjam looks: every example on the component doc
 * pages, and the sheets in scripts/fixtures/visual, rendered with an older
 * build and with the working tree, in light and dark, left to right and right
 * to left, with every dialog and popover opened once.
 *
 *   npm run test:visual                             against the newest v4 tag
 *   npm run test:visual -- --base v4.0.0-beta.2     against another tag or commit
 *   npm run test:visual -- --only card,badge        some pages
 *   npm run test:visual -- --expect card,badge      fail when any other page changed
 *   npm run test:visual -- --out <folder>           where the report goes (.visual)
 *
 * Run `npm run build` first: the working tree is read from dist/. The older
 * build is made from git, once per commit, in node_modules/.cache. Open
 * <out>/index.html for the pictures: before, after, and the difference in red.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { ROOT, findChrome } from './lib/chrome.mjs';
import { launchEngine } from './lib/pointer.mjs';
import { PAGES, componentPages, examples } from './lib/examples.mjs';
import { compare, compile, sheet } from './lib/visual.mjs';

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? undefined : process.argv[i + 1] ?? ''; };
const list = (v) => v?.split(',').map((s) => s.trim()).filter(Boolean);
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();

const base = arg('base') ?? git('tag', '--list', 'v4*', '--sort=-creatordate').split('\n')[0];
const only = list(arg('only'));
const expect = list(arg('expect'));
const out = resolve(ROOT, arg('out') ?? '.visual');
const SHEETS = join(ROOT, 'scripts', 'fixtures', 'visual');

/** The plugin and doc pages at `ref`, built once and kept. */
function checkout(ref) {
  const sha = git('rev-parse', '--short=12', `${ref}^{commit}`);
  const dir = join(ROOT, 'node_modules', '.cache', 'frutjam-visual', sha);
  if (!existsSync(join(dir, 'dist', 'plugin.js'))) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    execFileSync('git', ['archive', '--format=tar', '-o', join(dir, 'src.tar'), sha, 'src', 'scripts', 'packages', 'index.js', 'package.json', 'docs/src/content/docs/en/components'], { cwd: ROOT });
    execFileSync('tar', ['-xf', 'src.tar'], { cwd: dir });
    execFileSync(process.execPath, ['scripts/build-plugin.mjs'], { cwd: dir, stdio: 'ignore' });
    rmSync(join(dir, 'src.tar'));
  }
  return dir;
}

const pick = (names) => (only ? names.filter((n) => only.includes(n)) : names);
const sheets = Object.fromEntries(pick(readdirSync(SHEETS).filter((f) => f.endsWith('.html')).map((f) => basename(f, '.html')))
  .map((n) => [`${n} sheet`, sheet(join(SHEETS, `${n}.html`))]));
const pagesIn = (dir) => ({ ...Object.fromEntries(pick(componentPages(dir)).map((n) => [n, examples(n, dir)])), ...sheets });

if (!existsSync(join(ROOT, 'dist', 'plugin.js'))) throw new Error('dist/plugin.js is missing: run npm run build first');
const started = Date.now();
const old = checkout(base);
const sides = { before: { pages: pagesIn(join(old, 'docs', 'src', 'content', 'docs', 'en', 'components')) }, after: { pages: pagesIn(PAGES) } };
await Promise.all([
  compile(join(old, 'dist', 'plugin.js'), Object.values(sides.before.pages).flat()).then((css) => (sides.before.css = css)),
  compile(join(ROOT, 'dist', 'plugin.js'), Object.values(sides.after.pages).flat()).then((css) => (sides.after.css = css)),
]);

const browser = await launchEngine(await import('playwright'), 'chromium', findChrome());
if (!browser) throw new Error('no Chrome found: set CHROME_PATH');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'img'), { recursive: true });
const shown = [];
let results;
try {
  results = await compare(browser, sides, {
    onResult: (r) => {
      if (r.status === 'same') return;
      const id = `${r.page} ${r.example + 1} ${r.state} ${r.theme} ${r.dir}`.replace(/[^\w]+/g, '-');
      const file = (side, png) => { if (!png) return null; writeFileSync(join(out, 'img', `${id}.${side}.png`), png); return `img/${id}.${side}.png`; };
      shown.push({ ...r, before: file('before', r.before), after: file('after', r.after), diff: file('diff', r.diff) });
    },
  });
} finally {
  await browser.close();
}

const names = Object.keys(sides.after.pages);
const summary = names.map((page) => {
  const mine = results.filter((r) => r.page === page);
  const n = (s) => mine.filter((r) => r.status === s).length;
  return { page, pictures: mine.length, changed: n('changed'), markup: n('markup'), new: n('new'), most: Math.max(0, ...mine.map((r) => r.share)) };
});
writeFileSync(join(out, 'summary.json'), JSON.stringify({ base, summary }, null, 1));

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const label = { changed: 'looks different', markup: 'markup changed', new: 'new example' };
const order = (r) => [r.page, r.example, r.state, r.dir, r.theme === 'light' ? 0 : 1].map((v) => String(v).padStart(4, '0')).join('|');
writeFileSync(join(out, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><title>Frutjam: ${esc(base)} and the working tree</title>
<style>body{font:14px/1.5 system-ui;margin:2rem;color:#16181d}table{border-collapse:collapse}td,th{padding:.25rem .75rem;text-align:start;border-bottom:1px solid #ddd}figure{margin:0;flex:1 1 0;min-width:0}img{max-width:100%;border:1px solid #ddd}.row{display:flex;gap:1rem;margin:.5rem 0 2rem}h2{margin-top:3rem}</style>
<h1>${esc(base)} and the working tree</h1>
<table><tr><th>Page<th>Pictures<th>Look different<th>Markup changed<th>New<th>Most pixels changed</tr>${summary.filter((s) => s.changed || s.markup || s.new).map((s) => `<tr><td><a href="#${esc(s.page)}">${esc(s.page)}</a><td>${s.pictures}<td>${s.changed}<td>${s.markup}<td>${s.new}<td>${(s.most * 100).toFixed(1)}%</tr>`).join('')}</table>
${names.map((page) => { const mine = shown.filter((r) => r.page === page).sort((a, b) => (order(a) < order(b) ? -1 : 1)); return mine.length ? `<h2 id="${esc(page)}">${esc(page)}</h2>${mine.map((r) => `<h3>${esc(r.title)} ${esc(r.state)}, ${r.theme}, ${r.dir}: ${label[r.status]}</h3><div class="row">${['before', 'after', 'diff'].map((k) => (r[k] ? `<figure><figcaption>${k}</figcaption><a href="${r[k]}"><img loading="lazy" src="${r[k]}" alt="${k}"></a></figure>` : '')).join('')}</div>`).join('')}` : ''; }).join('')}</html>`);

const touched = summary.filter((s) => s.changed || s.markup || s.new);
console.log(`${results.length} pictures of ${names.length} pages against ${base}, in ${Math.round((Date.now() - started) / 1000)} s.`);
for (const s of touched) console.log(`  ${s.page.padEnd(20)} ${s.changed} of ${s.pictures} look different${s.markup ? `, ${s.markup} with changed markup` : ''}${s.new ? `, ${s.new} new` : ''} (up to ${(s.most * 100).toFixed(1)}% of the pixels)`);
if (!touched.length) console.log('  nothing changed');
console.log(`Report: ${join(out, 'index.html')}`);
if (expect) {
  const surprise = touched.filter((s) => s.changed && !expect.includes(s.page.replace(/ sheet$/, '')));
  if (surprise.length) { console.error(`Changed, but not in --expect: ${surprise.map((s) => s.page).join(', ')}`); process.exitCode = 1; }
}
