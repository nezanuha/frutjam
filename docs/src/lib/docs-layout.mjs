/**
 * The doc categories, src/content/docs/<lang>/<category>/, all of them in
 * the docs layout (layouts/Shell.astro, built from the docs-layout block).
 * Read by the routes and the rehype plugins, so it lives in plain JavaScript.
 */
export const DOCS_LAYOUT_CATEGORIES = ['components', 'docs', 'blocks', 'plugins'];

/** A doc page, from its file path: its language and category, or undefined. */
export function docsLayoutPage(path) {
  const m = (path ?? '').replace(/\\/g, '/').match(/\/content\/docs\/([\w-]+)\/([\w-]+)\/[^/]+\.mdx$/);
  return m && DOCS_LAYOUT_CATEGORIES.includes(m[2]) ? { lang: m[1], category: m[2] } : undefined;
}
