/**
 * The origin the site is built for: canonical URLs, hreflang, the sitemap,
 * JSON-LD and the .md pages all name it.
 *
 *   npm run build                                   frutjam.com
 *   SITE_URL=https://next.frutjam.com npm run build a preview
 *
 * Any origin but frutjam.com is a preview: every page says noindex (meta tag,
 * X-Robots-Tag header, a robots.txt without the sitemap), a banner says which
 * docs these are, and image URLs on cdn.frutjam.com (which serves frutjam.com's
 * files) point at the preview's own copies. A staging build can never be
 * indexed by mistake.
 */
export const PRODUCTION = 'https://frutjam.com';
export const SITE = (process.env.SITE_URL || PRODUCTION).replace(/\/+$/, '');
export const PREVIEW = SITE !== PRODUCTION;
