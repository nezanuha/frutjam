/**
 * The doc categories whose pages are in the docs layout (layouts/Shell.astro,
 * built from the docs-layout block): Frutjam and Tailwind only, no
 * typography plugin, so no `not-prose` to opt out of it. Read by the routes,
 * the content components and the rehype plugins, so it lives in plain
 * JavaScript.
 */
export const DOCS_LAYOUT_CATEGORIES = ['components', 'docs', 'blocks', 'plugins'];

/** A doc page in the docs layout, from its file path: its language and category, or undefined. */
export function docsLayoutPage(path) {
  const m = (path ?? '').replace(/\\/g, '/').match(/\/content\/docs\/([\w-]+)\/([\w-]+)\/[^/]+\.mdx$/);
  return m && DOCS_LAYOUT_CATEGORIES.includes(m[2]) ? { lang: m[1], category: m[2] } : undefined;
}
