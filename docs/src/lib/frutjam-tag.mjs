/**
 * The npm tag these docs install Frutjam with. Change it here, and only here.
 *
 * During the beta, 4.0 is a prerelease on the dist-tag `next` and npm's
 * `latest` is still 2.x: a plain `npm install frutjam` installs 2.x, and a
 * range such as `frutjam@4` matches no prerelease. Once 4.0.0 is `latest`,
 * set FRUTJAM_TAG to '4', and on the next build every install command, CDN
 * link and codemod command follows: the installation page in all its
 * languages, the migration page, the blog posts, the components FAQ and the
 * preview banner.
 *
 * Markdown and MDX write the package as `frutjam@%FRUTJAM_TAG%`: on a page
 * remark-frutjam-tag.mjs fills it in, and in the .md copies withFrutjamTag
 * does. Interface strings take the whole package as `%(package)s`.
 */
export const FRUTJAM_TAG = 'next';
export const FRUTJAM_PACKAGE = `frutjam@${FRUTJAM_TAG}`;
export const TAG_TOKEN = '%FRUTJAM_TAG%';

/** Text with the tag filled in wherever it says `%FRUTJAM_TAG%`. */
export const withFrutjamTag = (text) => text.replaceAll(TAG_TOKEN, FRUTJAM_TAG);
