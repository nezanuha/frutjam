/**
 * Doc pages in the docs layout open as the docs-layout block does: a lead
 * paragraph, then the "On this page" accordion that stands in for the aside
 * below 80rem.
 *
 * Their source opens with the description repeated from the frontmatter,
 * then a longer description; component and block pages follow it with the
 * meta line (CSS-only, frameworks, accessibility; CLAUDE.md). On the page:
 *
 * - the first is dropped when a longer description follows, which says it
 *   again (the frontmatter description is still the page's meta
 *   description). On component and block pages the second paragraph always
 *   is one (CLAUDE.md); a docs page's second paragraph may say something
 *   else (the overview, shapes), so there it counts as one when it shares at
 *   least half of the first's words, in English, and every language follows
 *   the English page;
 * - the next is the lead (`para`), and a page with a single paragraph keeps
 *   it as the lead;
 * - on a component or block page, the third is the meta line, small and
 *   muted (`para-sm text-muted`);
 * - any paragraph after them stays as it is;
 * - the accordion, with the page's h2s, follows the intro (`not-rich-text`:
 *   the rich-text around it leaves it to the accordion and the toc).
 *
 * Runs after rehype-doc-headings, which gives the headings their ids and
 * lists them in the frontmatter's `toc`. The source is untouched, so the
 * .md version, the translations and the other layouts are unchanged.
 */
import { readFileSync } from 'node:fs';
import { docsLayoutPage } from './docs-layout.mjs';

const strings = new Map();
function t(lang, key) {
  if (!strings.has(lang)) {
    try {
      strings.set(lang, JSON.parse(readFileSync(new URL(`../data/i18n/${lang}.json`, import.meta.url), 'utf8')));
    } catch {
      strings.set(lang, {});
    }
  }
  return strings.get(lang)[key] || key;
}

/** The paragraphs an MDX source opens with, before its first other block. */
function openingParagraphs(source) {
  const body = source.replace(/\r\n?/g, '\n').split(/^---$/m).slice(2).join('---');
  const paragraphs = [];
  for (const block of body.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean)) {
    if (/^(import |export )/.test(block)) continue;
    if (/^[<#|`{!>*-]|^\d+\./.test(block)) break;
    paragraphs.push(block);
  }
  return paragraphs;
}

const restated = new Map();
/** Does the English page's second paragraph say its first again, at length? */
function restatesDescription(file) {
  const english = file.replace(/\\/g, '/').replace(/\/content\/docs\/[\w-]+\//, '/content/docs/en/');
  if (!restated.has(english)) {
    let answer = false;
    try {
      const [first, second] = openingParagraphs(readFileSync(english, 'utf8'));
      const words = (text) => new Set(text.toLowerCase().replace(/[`*_()[\],.:;!?"']/g, ' ').split(/\s+/).filter((w) => w.length > 3));
      if (second) {
        const a = words(first);
        const b = words(second);
        answer = [...a].filter((w) => b.has(w)).length >= a.size / 2;
      }
    } catch {}
    restated.set(english, answer);
  }
  return restated.get(english);
}

const el = (tagName, properties, children = []) => ({ type: 'element', tagName, properties, children });
const text = (value) => ({ type: 'text', value });

export default function rehypeDocIntro() {
  return (tree, file) => {
    const path = file.path ?? file.history?.[0];
    const page = docsLayoutPage(path);
    if (!page) return;
    const { lang, category } = page;

    // The paragraphs before the first other block; imports and blank text
    // between them do not count.
    const intro = [];
    for (const node of tree.children) {
      if (node.type === 'mdxjsEsm' || (node.type === 'text' && !node.value.trim())) continue;
      if (node.type === 'element' && node.tagName === 'p') intro.push(node);
      else break;
    }
    if (!intro.length) return;

    const last = intro.at(-1);
    const restates = ['components', 'blocks'].includes(category) || restatesDescription(path);
    if (intro.length >= 2 && restates) tree.children.splice(tree.children.indexOf(intro.shift()), 1);
    intro[0].properties = { ...intro[0].properties, className: ['para'] };
    if (intro.length >= 2 && ['components', 'blocks'].includes(category)) {
      intro[1].properties = { ...intro[1].properties, className: ['para-sm', 'text-muted'] };
    }

    const toc = file.data.astro?.frontmatter?.toc ?? [];
    if (!toc.length) return;
    const label = t(lang, 'On this page');
    const accordion = el('div', { className: ['accordion', 'not-rich-text', 'xl:hidden'], dataPagefindIgnore: '' }, [
      el('details', {}, [
        el('summary', {}, [text(label)]),
        el('div', { className: ['accordion-content'] }, [
          el('nav', { className: ['toc-rail', 'text-sm'], ariaLabel: label }, [
            el('ul', { className: ['toc-list'] }, toc.map((h2) => el('li', {}, [el('a', { className: ['toc-link'], href: `#${h2.id}` }, [text(h2.text)])]))),
          ]),
        ]),
      ]),
    ]);
    tree.children.splice(tree.children.indexOf(last) + 1, 0, accordion);
  };
}
