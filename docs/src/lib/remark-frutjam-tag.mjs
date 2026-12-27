/**
 * Fills in the install tag that Markdown and MDX pages write as
 * `frutjam@%FRUTJAM_TAG%` (src/lib/frutjam-tag.mjs): in fenced code, inline
 * code, text and raw HTML. It runs before remark-snippet-fences, which turns
 * a <Snippet>'s fences into props, so a snippet's code is filled in too.
 */
import { TAG_TOKEN, withFrutjamTag } from './frutjam-tag.mjs';

const TYPES = new Set(['code', 'inlineCode', 'text', 'html']);

export default function remarkFrutjamTag() {
  return (tree) => {
    const visit = (node) => {
      if (TYPES.has(node.type) && node.value.includes(TAG_TOKEN)) node.value = withFrutjamTag(node.value);
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}
