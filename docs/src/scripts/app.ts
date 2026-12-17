/**
 * frutjam.com's site script (frontend/src/js/app.js and its modules), ported
 * unchanged apart from types and search, which uses Pagefind's full-text index.
 */
import mteStyles from 'markdown-text-editor/style.css?url';

function getParentPathSegment(path: string) {
  const normalizedPath = path.replace(/\/+$/, '');
  const segments = normalizedPath.split('/').filter(Boolean);
  return segments.length > 1 ? segments[segments.length - 2] : '/';
}

function initTagManager() {
  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.textContent = `
        (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
        new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
        j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
        'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
        })(window,document,'script','dataLayer','GTM-NXRKTW2T');
    `;
  document.head.appendChild(script);
}

// ── components/themeSelector.js ─────────────────────────────────────────────

function detectSystemTheme() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'darkberry' : 'snowberry';
}

function applyTheme(theme: string) {
  const themeToRender = theme === 'system' ? detectSystemTheme() : theme;
  document.documentElement.setAttribute('data-theme', themeToRender);

  const container = document.getElementById('themeSelectorPopover');
  if (container) {
    container.querySelectorAll('.menu-item').forEach((item) => item.classList.remove('menu-active'));
    container.querySelector(`.menu-item.${theme}-theme`)?.classList.add('menu-active');
  }
  // The docs layout's menus (ThemeMenu.astro): the chosen item is selected.
  document.querySelectorAll<HTMLElement>('[data-theme-option]').forEach((item) => {
    item.classList.toggle('menu-active', item.dataset.themeOption === theme);
  });
}

/** Every theme radio on the page: the old header's and the docs layout's. */
const THEME_RADIOS = 'input[name="theme"], input[data-theme-radio]';

const saveTheme = (theme: string) => localStorage.setItem('selected-theme', theme);
const loadSavedTheme = () => localStorage.getItem('selected-theme') || 'system';

function initThemeSelector() {
  const savedTheme = loadSavedTheme();
  applyTheme(savedTheme);

  document.querySelectorAll<HTMLInputElement>(THEME_RADIOS).forEach((radio) => {
    radio.checked = radio.value === savedTheme;
  });

  document.querySelectorAll<HTMLInputElement>(THEME_RADIOS).forEach((radio) => {
    radio.addEventListener('change', (e) => {
      const selectedTheme = (e.target as HTMLInputElement).value;
      saveTheme(selectedTheme);
      applyTheme(selectedTheme);
      document.querySelectorAll<HTMLInputElement>(THEME_RADIOS).forEach((r) => {
        r.checked = r.value === selectedTheme;
      });
    });
  });

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (loadSavedTheme() === 'system') applyTheme('system');
  });
}

// ── utils/search.js ──────────────────────────────────────────────────────────

/** The parts of Pagefind's browser API the search modal uses. */
interface PagefindSection {
  title: string;
  url: string;
  excerpt: string;
}
interface PagefindPage extends PagefindSection {
  meta: { title: string; category?: string };
  sub_results: PagefindSection[];
}
interface Pagefind {
  init(): Promise<void>;
  debouncedSearch(query: string, options?: object, delay?: number): Promise<{ results: Array<{ data(): Promise<PagefindPage> }> } | null>;
}

/**
 * The interface strings the script writes, in the page's language: the
 * layout (Shell.astro) puts them in #site-strings, keyed by their English
 * text, which is also the fallback.
 */
let siteStrings: Record<string, string> | undefined;
function ui(key: string, values: Record<string, string> = {}) {
  siteStrings ??= JSON.parse(document.getElementById('site-strings')?.textContent || '{}');
  return (siteStrings![key] || key).replace(/%\((\w+)\)s/g, (_, name) => values[name] ?? '');
}

/** Tells a screen reader what just happened (the layout's polite status region). */
function announce(text: string) {
  const status = document.getElementById('site-status');
  if (!status) return;
  status.textContent = '';
  requestAnimationFrame(() => { status.textContent = text; });
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Pages are built as files (button.html) but served without the extension. */
const cleanUrl = (url: string) => url.replace(/\.html(?=#|$)/, '');

async function initializeSearch() {
  let modal = document.getElementById('searchModal') as HTMLDialogElement | null;
  if (modal) {
    if (!modal.open) modal.showModal();
    modal.querySelector<HTMLInputElement>('#search-input')?.focus();
    return;
  }

  try {
    // Pagefind: a full-text index built from the finished pages
    // (astro.config.mjs). It picks the index for this page's <html lang>, so
    // every language searches its own pages. The path is built at runtime:
    // the files exist only in the built site, never in the source.
    const pagefindPath = '/pagefind/pagefind.js';
    const pagefind: Pagefind | null = await import(/* @vite-ignore */ pagefindPath).catch(() => null);
    await pagefind?.init();

    const empty = `<p class="para-sm text-center text-muted py-4">${escapeHtml(ui('Type to search...'))}</p>`;
    const modalHtml = `
        <dialog class="modal modal-center modal-middle" id="searchModal" aria-label="${escapeHtml(ui('Search Frutjam'))}">
          <div class="modal-content h-104 overflow-hidden">
            <input type="search" id="search-input" placeholder="${escapeHtml(ui('Search...'))}" aria-label="${escapeHtml(ui('Search Frutjam'))}" class="input input-pill w-full" autocomplete="off">
            <div id="search-results" class="flex flex-col gap-1 mt-3 overflow-auto h-72 scrollbar-thin" aria-live="polite">
                ${empty}
            </div>
            <div class="flex justify-end mt-3">
                <button type="button" class="btn btn-ghost btn-sm" onclick="searchModal.close()">
                    ${escapeHtml(ui('Close'))}
                    <kbd class="kbd kbd-xs max-lg:hidden" aria-hidden="true">Esc</kbd>
                </button>
            </div>
          </div>
          <button type="button" class="modal-backdrop" onclick="searchModal.close()" tabindex="-1" aria-hidden="true"></button>
        </dialog>`;

    document.body.insertAdjacentHTML('beforeend', modalHtml);
    modal = document.getElementById('searchModal') as HTMLDialogElement;
    const input = modal.querySelector<HTMLInputElement>('#search-input')!;
    const resultsDiv = modal.querySelector<HTMLDivElement>('#search-results')!;

    const message = (text: string, className = 'para-sm text-center text-muted py-4') => {
      const p = document.createElement('p');
      p.className = className;
      p.textContent = text;
      resultsDiv.replaceChildren(p);
    };

    input.addEventListener('input', async (e) => {
      const query = (e.target as HTMLInputElement).value.trim();
      if (!query) {
        resultsDiv.innerHTML = empty;
        return;
      }
      if (!pagefind) {
        // `npm run dev` has no index: it is built with the site.
        message(ui('Search is available on the built site'));
        return;
      }

      // Waits for typing to pause; a newer query makes this one return null.
      const search = await pagefind.debouncedSearch(query, {}, 150);
      if (!search) return;
      const pages = await Promise.all(search.results.slice(0, 8).map((result) => result.data()));

      // One row per matching section, like the headings-only search before,
      // with the matched words shown in context.
      const rows = pages.flatMap((page) => {
        const sections = page.sub_results.length ? page.sub_results.slice(0, 3) : [{ title: page.meta.title, url: page.url, excerpt: page.excerpt }];
        return sections.map((section) => ({
          url: cleanUrl(section.url),
          title: section.title && section.title !== page.meta.title ? `${page.meta.title} > ${section.title}` : page.meta.title,
          category: page.meta.category ?? '',
          excerpt: section.excerpt,
        }));
      });

      if (!rows.length) {
        message(ui('No results for "%(query)s"', { query }));
        return;
      }
      // Titles come from page text, so they are escaped; excerpts are Pagefind's
      // own escaped HTML with <mark> around the matched words.
      resultsDiv.innerHTML = rows
        .map((row) => `
                    <a href="${escapeHtml(row.url)}" class="flex flex-col gap-0.5 p-3 rounded-lg hover:bg-base-hover" onclick="searchModal.close()">
                        <span class="font-medium">${escapeHtml(row.title)}</span>
                        <span class="para-caption"><span class="uppercase">${escapeHtml(row.category)}</span> • ${row.excerpt}</span>
                    </a>
                `)
        .join('');
    });

    modal.showModal();
    requestAnimationFrame(() => input.focus());
  } catch (error) {
    console.error('Search failed to initialize:', error);
  }
}

// ── utils/snippet.js ─────────────────────────────────────────────────────────

function initSnippet() {
  document.addEventListener('click', async (event) => {
    const btn = (event.target as HTMLElement).closest('[data-copy-snippet]');
    if (!btn) return;

    // The code of the tab on show, or the only one (Snippet.astro).
    const container = btn.closest('[data-snippet]');
    const checkedRadio = container?.querySelector('.tabs input.tab:checked');
    const panel = checkedRadio ? checkedRadio.nextElementSibling : container;
    const code = panel?.querySelector('.code-block-code');
    if (!code) return;

    try {
      await navigator.clipboard.writeText(code.textContent ?? '');
      const tooltip = btn.closest('.tooltip')!;
      const label = tooltip.getAttribute('data-tip') ?? '';
      tooltip.setAttribute('data-tip', ui('Copied'));
      tooltip.classList.add('tooltip-success');
      announce(ui('Copied'));
      setTimeout(() => {
        tooltip.setAttribute('data-tip', label);
        tooltip.classList.remove('tooltip-success');
      }, 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  });
}

// ── utils/clipboard.js ───────────────────────────────────────────────────────

function initClipboard() {
  document.addEventListener('click', async (event) => {
    const btn = (event.target as HTMLElement).closest('[data-clipboard]');
    if (!btn) return;

    const textToCopy = btn.getAttribute('data-clipboard') ?? '';
    try {
      await navigator.clipboard.writeText(textToCopy);
      const tooltip = btn.closest('.tooltip')!;
      const label = tooltip.getAttribute('data-tip') ?? '';
      tooltip.setAttribute('data-tip', ui('Copied'));
      tooltip.classList.add('tooltip-success');
      announce(ui('Copied'));
      setTimeout(() => {
        tooltip.setAttribute('data-tip', label);
        tooltip.classList.remove('tooltip-success');
      }, 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  });
}

function copyPage(btnId: string) {
  const btn = document.getElementById(btnId) as HTMLButtonElement | null;
  if (!btn) return;

  btn.addEventListener('click', async () => {
    const mdUrl = `${window.location.href.replace(/[?#].*$/, '').replace(/\/$/, '')}.md`;
    const originalContent = btn.innerHTML;
    btn.innerHTML = `<span class="loading loading-xs" aria-hidden="true"></span>${escapeHtml(ui('Copy Page'))}`;
    btn.disabled = true;

    try {
      const response = await fetch(mdUrl);
      if (!response.ok) throw new Error(`${mdUrl}: ${response.status}`);
      await navigator.clipboard.writeText(await response.text());
      btn.innerHTML = `<svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>${escapeHtml(ui('Page copied'))}`;
      announce(ui('Page copied'));
    } catch (err) {
      console.error(err);
      btn.textContent = ui('Could not copy the page');
      announce(ui('Could not copy the page'));
    } finally {
      setTimeout(() => {
        btn.innerHTML = originalContent;
        btn.disabled = false;
      }, 2000);
    }
  });
}

// ── utils/tocScrollspy.js ────────────────────────────────────────────────────

function initTocScrollspy() {
  const tocLinks = [...document.querySelectorAll<HTMLAnchorElement>('#toc-menu .toc-link')];
  if (!tocLinks.length) return;

  const article = document.querySelector('article');
  if (!article) return;

  /**
   * Only track headings the contents list actually shows. A page whose list
   * is top-level only — the plugin pages, with thirty sections — still has
   * its h3s in the article, and tracking one of those matched no link, so
   * the highlight blinked off every time the reader scrolled into a
   * subsection and back on at the next h2. Ignoring them keeps the enclosing
   * section lit the whole way through it.
   */
  const linkable = new Set(
    tocLinks.map((l) => l.getAttribute('href')?.slice(1)).filter((id): id is string => Boolean(id)),
  );
  const headings = [...article.querySelectorAll<HTMLElement>('h2[id], h3[id]')]
    .filter((h) => linkable.has(h.id));
  if (!headings.length) return;

  let ticking = false;
  let cachedOffsets = headings.map((h) => h.offsetTop);

  /**
   * The element that actually scrolls, found by walking up rather than
   * assumed to be the nearest div. The plugin page puts the list straight
   * into the sticky sidebar and the component pages wrap it in a box of
   * their own; `closest('div')` picked the wrong one of those and then
   * scrolled something that could not scroll.
   */
  const tocContainer = (() => {
    for (let el = document.querySelector('#toc-menu')?.parentElement; el; el = el.parentElement) {
      const overflowY = getComputedStyle(el).overflowY;
      if (overflowY === 'auto' || overflowY === 'scroll') return el;
      if (el.tagName === 'BODY') break;
    }
    return null;
  })();
  let lastActiveId: string | null = null;
  let tocScrollTimer: ReturnType<typeof setTimeout>;

  let resizeTimer: ReturnType<typeof setTimeout>;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { cachedOffsets = headings.map((h) => h.offsetTop); }, 200);
  }, { passive: true });

  function update() {
    const scrollY = window.scrollY + 100;
    let activeId: string | null = null;
    for (let i = 0; i < headings.length; i++) {
      if (cachedOffsets[i] <= scrollY) activeId = headings[i].id;
      else break;
    }
    if (activeId !== lastActiveId) {
      lastActiveId = activeId;
      clearTimeout(tocScrollTimer);
      tocScrollTimer = setTimeout(() => {
        /**
         * `menu-active` paints the highlight; `aria-current` is what says it
         * out loud. Without the attribute a screen reader reader gets no
         * sense of position in the page at all — the highlight is colour and
         * nothing else. Set on the link rather than removed from the others,
         * so exactly one entry is ever current.
         */
        tocLinks.forEach((link) => {
          const isCurrent = link.getAttribute('href') === `#${activeId}`;
          if (link.classList.contains('menu-item')) link.classList.toggle('menu-active', isCurrent);
          if (isCurrent) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
        const activeLink = tocLinks.find((l) => l.getAttribute('href') === `#${activeId}`);
        /**
         * Only move the list when the highlight would otherwise be off it.
         * Re-centring on every heading means the contents slide under the
         * reader's eyes the whole way down the page, which is the jumping
         * people report — and on a page with thirty sections it happens
         * constantly. A margin keeps the next entry or two in view, so the
         * list settles instead of tracking the scroll.
         */
        if (activeLink && tocContainer && tocContainer.scrollHeight > tocContainer.clientHeight) {
          const link = activeLink.getBoundingClientRect();
          const box = tocContainer.getBoundingClientRect();
          const margin = 48;
          const above = link.top < box.top + margin;
          const below = link.bottom > box.bottom - margin;
          if (above || below) {
            const offset = link.top - box.top + tocContainer.scrollTop;
            tocContainer.scrollTo({
              top: offset - tocContainer.clientHeight / 2 + link.height / 2,
              behavior: 'smooth',
            });
          }
        }
      }, 80);
    }
  }

  window.addEventListener('scroll', () => {
    if (!ticking) {
      requestAnimationFrame(() => { update(); ticking = false; });
      ticking = true;
    }
  }, { passive: true });

  update();
}

// ── app.js ───────────────────────────────────────────────────────────────────

async function initApp() {
  const pathName = window.location.pathname;
  const directoryName = getParentPathSegment(pathName);

  if (import.meta.env.PROD) initTagManager();
  initThemeSelector();

  (window as unknown as { openSearch: () => Promise<void> }).openSearch = initializeSearch;
  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-site-search]')) initializeSearch();
  });

  // ⌘K on a Mac, Ctrl+K elsewhere, on every page and at every width. e.code
  // is the key's place, so Caps Lock, Shift and a non-Latin layout (where K
  // types another letter) open it too.
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      initializeSearch();
    }
  });
  // The hint shows the key this keyboard uses.
  if (!/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) {
    document.querySelectorAll('[data-shortcut="search"]').forEach((kbd) => { kbd.textContent = 'Ctrl K'; });
  }

  initSnippet();

  if (['/', 'components', 'docs', 'plugins', 'blocks', 'blog'].includes(directoryName)) {
    // Centre the current page's link in the sidebar. scrollIntoView would also
    // scroll the window whenever the sidebar does not start at the top (under
    // a banner), opening the page part-way down.
    // The docs layout scrolls its nav (sidebar-nav); the old one the sidebar.
    const sidebar = document.querySelector<HTMLElement>('#site-nav .sidebar-nav') ?? document.querySelector<HTMLElement>('.sidebar');
    const active = sidebar?.querySelector<HTMLElement>('[aria-current="page"], .menu-active');
    if (sidebar && active) {
      const offset = active.getBoundingClientRect().top - sidebar.getBoundingClientRect().top;
      sidebar.scrollTop += offset - (sidebar.clientHeight - active.offsetHeight) / 2;
    }

    copyPage('copy-page');
    initClipboard();
    initTocScrollspy();

    await initMarkdownEditors();
  }
}

/**
 * The editors on the plugin page, and the two on the home page.
 *
 * Each demo is a class, and the options live here rather than in an attribute
 * on the textarea: the docs page then only has to say which demo it wants, and
 * what a demo actually does is readable in one place instead of spread across
 * escaped JSON in MDX.
 *
 * Add a demo by adding a line. The key is the class, so `mte-variables` means
 * `<textarea class="mte-variables">`.
 */
const MTE_DEMOS: Record<string, Record<string, unknown>> = {
  // the two the home page and the older docs pages already use
  'plain-markdown-editor': {},
  'hybrid-markdown-editor': { mode: 'hybrid' },

  // modes, side by side
  'mte-hybrid': { mode: 'hybrid' },
  'mte-plain': {},

  // how small it goes
  'mte-minimal': {
    toolbar: ['bold', 'italic', 'link'],
    footer: false,
    minHeight: 120,
  },

  // a comment box: no headings, no images, counts what matters
  'mte-comment': {
    toolbar: ['bold', 'italic', 'strikethrough', 'link', 'code', 'ul', 'ol'],
    footer: { chars: true, words: true, line: false, col: false },
    minHeight: 140,
    find: false,
  },

  // a CMS body field: H1 belongs to the page, so the dropdown starts at H2
  'mte-blog': {
    mode: 'hybrid',
    toolbar: [
      'undo', 'redo', { heading: { levels: [2, 3, 4] } }, 'bold', 'italic',
      'blockquote', 'ul', 'ol', 'code', 'codeblock', 'table', 'link', 'image',
      'preview',
    ],
    footer: { words: true, chars: true, line: true, col: true },
  },

  // merge tags, with sample values the preview substitutes
  'mte-variables': {
    toolbar: ['bold', 'italic', 'variables', 'preview'],
    variables: [
      { label: 'First name', value: '{{first_name}}', sample: 'Hannes' },
      { label: 'Company', value: '{{company}}', sample: 'Northwind' },
      {
        label: 'Invoice',
        items: [
          { label: 'Number', value: '{{invoice.number}}', sample: 'INV-2026-0041' },
          { label: 'Total', value: '{{invoice.total}}', sample: '€1,240.00' },
          { label: 'Due date', value: '{{invoice.due}}', sample: '12 December 2026' },
        ],
      },
    ],
  },

  // type a draft, reload the page, and it offers it back
  'mte-autosave': { autosave: { key: 'docs-demo' } },

  // a document long enough that finding something in it is the point
  'mte-find': { mode: 'hybrid' },

  // starts with a table in it, so the bar beside it has something to edit
  'mte-table': { mode: 'hybrid', tableBar: true },

  // every count the status bar can show
  'mte-footer': { footer: { line: true, col: true, chars: true, words: true } },
};

async function initMarkdownEditors() {
  const selector = Object.keys(MTE_DEMOS).map((name) => '.' + name).join(', ');
  if (!document.querySelector(selector)) return;

  // 2.0 stopped injecting a <style> tag and ships its CSS as a file, so
  // without this every editor on the page renders unstyled. Imported here
  // rather than in the global stylesheet because it is 113 kB that only the
  // handful of pages carrying a demo ever need, and this function has
  // already established one is present.
  // As a URL, not a CSS import: Astro would link an imported stylesheet from
  // every page that loads this script, demo or not.
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = mteStyles;
  await new Promise((done) => {
    link.onload = link.onerror = done;
    document.head.append(link);
  });
  const { default: MarkdownEditor } = await import('markdown-text-editor');

  for (const [name, options] of Object.entries(MTE_DEMOS)) {
    document.querySelectorAll('.' + name).forEach((element) => {
      new MarkdownEditor(element, { placeholder: 'Start writing...', ...options });
    });
  }
}

document.addEventListener('DOMContentLoaded', initApp);
