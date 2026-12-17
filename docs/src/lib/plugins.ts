/**
 * What a plugin page adds to the doc template (components/ComponentPage.astro):
 * the plugin's facts, a row of buttons under the page tools, and its
 * contents in groups. A plugin is a product read by someone deciding whether
 * to install anything, and then again to look one thing up, so its page
 * leads with the demo and the source, and a long page's contents are grouped.
 */
import { MTE_VERSION } from './site';

export interface TocItem {
  text: string;
  id: string;
  children: TocItem[];
}

export interface Plugin {
  /** The package's own name, which differs from the page's. */
  name: string;
  version: string;
  repo: string;
  npm: string;
  /** Anchors on the page for the buttons. */
  demo: string;
  install: string;
  /** What the AI assistants are asked to help with. */
  task: string;
  /** Top-level sections by group, as GitHub-style slugs of the `##` headings. */
  groups: Array<{ label: string; ids: string[] }>;
}

export const PLUGINS: Record<string, Plugin> = {
  'markdown-editor': {
    name: 'Markdown Text Editor',
    version: MTE_VERSION,
    repo: 'https://github.com/nezanuha/markdown-text-editor',
    npm: 'https://www.npmjs.com/package/markdown-text-editor',
    demo: '#markdown-editor-demo',
    install: '#installation',
    task: 'add the Markdown Text Editor plugin to my project. Include the correct options, events and class names.',
    // Grouped by hand: the order a page reads in is not the order things are
    // looked up in, and no heuristic knows which is which.
    groups: [
      { label: 'Start here', ids: ['markdown-editor-demo', 'everything-it-does', 'installation', 'two-ways-to-write'] },
      { label: 'Configure', ids: ['every-option-in-one-table', 'set-it-up-for-the-job', 'toolbar', 'custom-tools'] },
      {
        label: 'Writing',
        ids: ['preview', 'find-and-replace', 'editing-tables', 'variables', 'draft-recovery', 'pasting-formatted-text', 'maths', 'status-bar'],
      },
      { label: 'Files and look', ids: ['uploading-files', 'theming', 'interface-language'] },
      {
        label: 'Build on it',
        ids: ['custom-renderer', 'content-security-policy', 'accessibility', 'what-it-does-to-stay-quick', 'reading-and-writing-content', 'keyboard', 'frameworks'],
      },
      { label: 'Moving over', ids: ['upgrading-from-1x', 'what-the-console-might-tell-you', 'how-it-compares', 'where-to-go-next'] },
    ],
  },
};

/**
 * The page's top-level sections in the plugin's groups. Each group takes its
 * entries from `toc`, in document order, and uses its id list only for
 * membership, so the highlight never jumps up and down as the page scrolls.
 * A section no group lists joins the last one. A translation far behind
 * English has other headings: below two thirds matched, the labels would
 * describe a page that is not there, so it gets one plain list.
 */
export function groupedToc(plugin: Plugin, toc: TocItem[]) {
  const matched = plugin.groups.map((g) => {
    const wanted = new Set(g.ids);
    return { label: g.label, items: toc.filter((h) => wanted.has(h.id)) };
  });
  const placed = new Set(matched.flatMap((g) => g.items.map((h) => h.id)));
  const leftover = toc.filter((h) => !placed.has(h.id));
  return placed.size >= toc.length * (2 / 3)
    ? matched.map((g, i) => (i === matched.length - 1 ? { ...g, items: [...g.items, ...leftover] } : g)).filter((g) => g.items.length)
    : [{ label: '', items: toc }];
}
