/**
 * The install tag lives in one place, src/lib/frutjam-tag.mjs, so the stable
 * release changes one line: `npm test` (and after a build, the built pages).
 *
 * The pages that tell a reader what to install or run write the package as
 * `frutjam@%FRUTJAM_TAG%` (Markdown, MDX) or `%(package)s` (interface
 * strings). This guards that none of them names a tag of its own, or the bare
 * `frutjam` that installs 2.x while 4.0 is a beta, and that the build leaves
 * no placeholder behind. Sample text inside component demos (the code block,
 * rich text) is an example, not an instruction, and is not checked.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';

import { FRUTJAM_PACKAGE, FRUTJAM_TAG, TAG_TOKEN, withFrutjamTag } from '../src/lib/frutjam-tag.mjs';
import remarkFrutjamTag from '../src/lib/remark-frutjam-tag.mjs';

const DOCS = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(DOCS, 'src');
const DIST = join(DOCS, 'dist');
const LANGS = readdirSync(join(SRC, 'content', 'docs'));

/** The sources that give install or codemod commands. */
const SOURCES = [
  ...LANGS.map((lang) => `src/content/docs/${lang}/docs/installation.mdx`),
  'src/content/docs/en/docs/migration.mdx',
  'src/content/blog/daisyui-css-only-alternative-tailwind-components.md',
  'src/content/blog/tailwind-css-alternatives.md',
  'src/content/blog/tailwind-css-htmx-components-no-javascript.md',
  'src/content/blog/zero-javascript-tailwind-css-ui-components.md',
  'src/lib/category-copy.ts',
  'src/lib/home-copy.ts',
  ...readdirSync(join(SRC, 'data', 'i18n')).map((f) => `src/data/i18n/${f}`),
];

/** A package spec with its own tag, or an install of the bare package. */
const HARDCODED = [
  /frutjam@(?!%FRUTJAM_TAG%|%\(package\)s)[\w.^~-]+/g,
  /\b(?:npm\s+(?:i|install|add)|pnpm\s+add|yarn\s+add|bun\s+add)(?:\s+(?:-D|--save-dev))?\s+frutjam(?![@\w-])/g,
  /\bnpm\/frutjam(?![@\w-])/g,
];

/** Each hardcoded spec in a text, as `line: match`. */
function hardcoded(text) {
  const found = [];
  text.split('\n').forEach((line, i) => {
    for (const re of HARDCODED) for (const m of line.matchAll(re)) found.push(`${i + 1}: ${m[0]}`);
  });
  return found;
}

const tree = (children) => ({ type: 'root', children });

describe('the install tag', () => {
  test('is one constant, and the package follows it', () => {
    assert.match(FRUTJAM_TAG, /^(next|\d+)$/, 'next during a beta, the major version after it');
    assert.equal(FRUTJAM_PACKAGE, `frutjam@${FRUTJAM_TAG}`);
    assert.equal(withFrutjamTag(`npm i -D frutjam@${TAG_TOKEN} && npx frutjam@${TAG_TOKEN} migrate`), `npm i -D ${FRUTJAM_PACKAGE} && npx ${FRUTJAM_PACKAGE} migrate`);
    assert.equal(withFrutjamTag('npm i -D frutjam-plugin-x'), 'npm i -D frutjam-plugin-x');
  });

  test('the remark plugin fills it in code, inline code, text and HTML, at any depth', () => {
    const doc = tree([
      { type: 'code', lang: 'bash', value: `npm i -D frutjam@${TAG_TOKEN}` },
      { type: 'paragraph', children: [{ type: 'text', value: `Run ` }, { type: 'inlineCode', value: `npx frutjam@${TAG_TOKEN} migrate` }] },
      { type: 'mdxJsxFlowElement', name: 'Snippet', attributes: [], children: [{ type: 'code', value: `@import "frutjam@${TAG_TOKEN}";` }] },
      { type: 'html', value: `<code>frutjam@${TAG_TOKEN}</code>` },
    ]);
    remarkFrutjamTag()(doc);
    assert.equal(doc.children[0].value, `npm i -D ${FRUTJAM_PACKAGE}`);
    assert.equal(doc.children[1].children[1].value, `npx ${FRUTJAM_PACKAGE} migrate`);
    assert.equal(doc.children[2].children[0].value, `@import "${FRUTJAM_PACKAGE}";`);
    assert.equal(doc.children[3].value, `<code>${FRUTJAM_PACKAGE}</code>`);
    assert.doesNotMatch(JSON.stringify(doc), /%FRUTJAM_TAG%/);
  });

  test('the check finds a tag of its own and the bare package, and lets third-party packages be', () => {
    assert.deepEqual(hardcoded('npm i -D frutjam@next\nnpm install frutjam\nhttps://cdn.jsdelivr.net/npm/frutjam/dist/x.css\nnpx frutjam@4 migrate'), [
      '1: frutjam@next', '2: npm install frutjam', '3: npm/frutjam', '4: frutjam@4',
    ]);
    assert.deepEqual(hardcoded(`npm i -D frutjam@${TAG_TOKEN}\nnpm i frutjam-plugin-x\n<code>npm i -D %(package)s</code>\nnpx frutjam migrate --check`), []);
  });

  test('no page that gives an install or codemod command names a tag of its own', () => {
    const problems = SOURCES.flatMap((file) => {
      const path = join(DOCS, file);
      assert.ok(existsSync(path), `${file} is missing: update SOURCES`);
      return hardcoded(readFileSync(path, 'utf8').replace(/\r\n/g, '\n')).map((hit) => `${file}:${hit}`);
    });
    assert.deepEqual(problems, [], `write frutjam@${TAG_TOKEN} (content) or %(package)s (strings) instead`);
  });

  test('every installation page installs through the constant', () => {
    for (const lang of LANGS) {
      const text = readFileSync(join(SRC, 'content', 'docs', lang, 'docs', 'installation.mdx'), 'utf8');
      assert.match(text, /npm i -D frutjam@%FRUTJAM_TAG%/, `${lang}/docs/installation.mdx`);
    }
  });
});

describe('the built site', { skip: !existsSync(join(DIST, 'index.html')) && 'no build: run `npm run build` first' }, () => {
  const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    return e.isDirectory() ? files(path) : /\.(html|md|txt)$/.test(e.name) ? [path] : [];
  });

  test('leaves no placeholder behind', () => {
    const left = files(DIST).filter((file) => /%FRUTJAM_TAG%|%\(package\)s/.test(readFileSync(file, 'utf8')));
    assert.deepEqual(left.map((file) => relative(DIST, file)), []);
  });

  test('installs, links and migrates with the constant', () => {
    const page = (path) => readFileSync(join(DIST, path), 'utf8');
    for (const lang of LANGS) {
      const base = lang === 'en' ? '' : `${lang}/`;
      assert.ok(page(`${base}docs/installation.html`).includes(`npm i -D ${FRUTJAM_PACKAGE}`), `${base}docs/installation.html`);
    }
    assert.ok(page('docs/installation.md').includes(`npm i -D ${FRUTJAM_PACKAGE}`), 'the installation page\'s .md copy');
    assert.ok(page('docs/migration.html').includes(`npx ${FRUTJAM_PACKAGE} migrate`), 'the migration page');
    assert.ok(page('index.html').includes(`<code>npx ${FRUTJAM_PACKAGE} migrate</code>`), 'the home page\'s upgrade card');
    const faq = page('components.html');
    assert.ok(faq.includes(`<code>npm i -D ${FRUTJAM_PACKAGE}</code>`), 'the components FAQ');
    assert.ok(faq.includes(`npm i -D ${FRUTJAM_PACKAGE} and add`), 'the components FAQPage JSON-LD');
  });
});
