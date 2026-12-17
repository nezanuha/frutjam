/**
 * Component pages in the docs layout open as the docs-layout block does: a
 * lead paragraph, then the "On this page" accordion that stands in for the
 * aside below 80rem.
 *
 * Their source opens with three paragraphs (CLAUDE.md): the description
 * repeated from the frontmatter, a longer description, and the meta line
 * (CSS-only, frameworks, accessibility). On the page:
 *
 * - the first is dropped: the longer description says it again, and the
 *   frontmatter description is still the page's meta description;
 * - the longer description is the lead (`para`);
 * - the meta line is small and muted (`para-sm text-muted`);
 * - any paragraph after them stays as it is, and a page with a single
 *   paragraph keeps it as the lead;
 * - the accordion, with the page's h2s, follows the intro (`not-rich-text`:
 *   the rich-text around it leaves it to the accordion and the toc).
 *
 * Runs after rehype-doc-headings, which gives the headings their ids and
 * lists them in the frontmatter's `toc`. The source is untouched, so the
 * .md version, the translations and the other layouts are unchanged.
 */
import { readFileSync } from 'node:fs';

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

const el = (tagName, properties, children = []) => ({ type: 'element', tagName, properties, children });
const text = (value) => ({ type: 'text', value });

/** A component page's language, from its path, or undefined for any other file. */
export function componentPageLang(path) {
  const m = (path ?? '').replace(/\\/g, '/').match(/\/content\/docs\/([\w-]+)\/components\/[^/]+\.mdx$/);
  return m?.[1];
}

export default function rehypeDocIntro() {
  return (tree, file) => {
    const lang = componentPageLang(file.path ?? file.history?.[0]);
    if (!lang) return;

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
    if (intro.length >= 3) {
      tree.children.splice(tree.children.indexOf(intro[0]), 1);
      intro[1].properties = { ...intro[1].properties, className: ['para'] };
      intro[2].properties = { ...intro[2].properties, className: ['para-sm', 'text-muted'] };
    } else {
      intro[0].properties = { ...intro[0].properties, className: ['para'] };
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
