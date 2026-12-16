/**
 * Code highlighting for the code-block component: Shiki tokenises, and each
 * TextMate scope maps to one of the library's syntax colors (text-code-keyword
 * and the rest, theme tokens that keep 4.5:1 in every theme). Every line is a
 * code-block-line, which code-block-lines numbers in CSS, so the numbers are
 * never copied or indexed.
 */
import { createHighlighter, type BundledLanguage, type Highlighter } from 'shiki';

const LANGS: Record<string, BundledLanguage> = {
  html: 'html', css: 'css', js: 'javascript', javascript: 'javascript', jsx: 'jsx',
  ts: 'typescript', typescript: 'typescript', vue: 'vue', svelte: 'svelte',
  bash: 'bash', sh: 'bash', shell: 'bash', python: 'python', py: 'python', json: 'json',
  php: 'php', blade: 'blade', ruby: 'ruby', erb: 'erb', twig: 'twig', django: 'twig',
};

let highlighter: Promise<Highlighter> | undefined;
const getHighlighter = () =>
  (highlighter ??= createHighlighter({ themes: ['github-light'], langs: [...new Set(Object.values(LANGS))] }));

/**
 * TextMate scopes → the library's syntax colors, most specific first. `null`
 * leaves the text in the code's own color. Whole class names, so Tailwind's
 * scan of this file generates them.
 */
const SCOPE_CLASSES: Array<[RegExp, string | null]> = [
  [/comment/, 'text-code-comment'],
  [/string\.unquoted|entity\.name\.(function|command)[^ ]*\.shell|variable\.parameter[^ ]*\.shell/, null],
  [/string|punctuation\.definition\.string/, 'text-code-string'],
  [/punctuation\.definition\.(tag|keyword)/, 'text-code-punctuation'],
  [/entity\.name\.tag|support\.class\.component/, 'text-code-tag'],
  [/entity\.other\.attribute-name|support\.type\.property-name/, 'text-code-attribute'],
  [/punctuation\.separator\.key-value|keyword\.operator/, 'text-code-punctuation'],
  [/keyword|storage\.type|storage\.modifier/, 'text-code-keyword'],
  [/constant\.numeric|keyword\.other\.unit|constant\.language/, 'text-code-number'],
  [/entity\.name\.function|support\.function|entity\.name\.(type|class)|support\.class/, 'text-code-function'],
  [/variable|support\.variable|meta\.object-literal\.key/, null],
  [/punctuation|meta\.brace/, 'text-code-punctuation'],
];

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function tokenClass(scopes: string[]): string | undefined {
  for (let i = scopes.length - 1; i >= 0; i--) {
    for (const [re, cls] of SCOPE_CLASSES) if (re.test(scopes[i])) return cls ?? undefined;
  }
  return undefined;
}

export async function highlightCode(code: string, lang = 'html'): Promise<string> {
  const hl = await getHighlighter();
  // Leading and trailing blank lines are dropped, as Pygments did.
  const source = code.replace(/^\s*\n/, '').replace(/\s+$/, '');
  const shikiLang = LANGS[lang] ?? 'html';
  const lines = hl.codeToTokensBase(source, { lang: shikiLang, theme: 'github-light', includeExplanation: true });

  const body = lines
    .map((line) =>
      `<span class="code-block-line">${line
        .map((token) => {
          if (!token.content.trim()) return escape(token.content);
          const parts = token.explanation?.length ? token.explanation : [{ content: token.content, scopes: [] }];
          return parts
            .map((part) => {
              const cls = tokenClass(part.scopes.map((s) => s.scopeName));
              return cls && part.content.trim() ? `<span class="${cls}">${escape(part.content)}</span>` : escape(part.content);
            })
            .join('');
        })
        .join('')}</span>`
    )
    .join('\n');

  // One line needs no number; a block of 100 lines or more a wider gutter.
  const numbered = lines.length > 1;
  const digits = String(lines.length).length;
  const classes = numbered ? 'code-block-code code-block-lines' : 'code-block-code';
  const style = numbered && digits > 2 ? ` style="--code-block-digits:${digits}"` : '';
  return `<pre class="${classes}"${style} tabindex="0"><code>${body}</code></pre>`;
}
