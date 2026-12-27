/**
 * The words of the category pages (/components, /docs, /blocks, /plugins), in
 * English. Each string is a key of src/data/i18n/<lang>.json; strings that
 * carry markup are HTML, and their links are %(name)s placeholders (see
 * `links` in components/CategoryPage.astro).
 *
 * The page and its FAQPage JSON-LD (lib/head.ts) both read the questions from
 * here, so what a search engine is told is what the page says.
 */

export interface Faq {
  q: string;
  /** HTML. */
  a: string;
}

export interface CategoryCopy {
  /** HTML, after the category's description. */
  intro: string;
  /** Heading above the list of the category's pages. */
  browse: string;
  /** The docs' reading order: page slugs, each with what it is for (HTML). */
  start?: Array<[slug: string, text: string]>;
  /** A short section on what this kind of page is. */
  about?: { heading: string; text?: string; points: Array<[term: string, text: string]> };
  faq: Faq[];
  /** The questions become FAQPage JSON-LD in the page's head. */
  faqJsonLd?: boolean;
}

export const CATEGORY_COPY: Record<string, CategoryCopy> = {
  components: {
    intro: 'Frutjam has 65+ components for Tailwind CSS v4: buttons, forms, navigation, overlays, data display and app layouts. Each one is a class name (<code>.btn</code>, <code>.card</code>, <code>.badge</code>) that works next to any Tailwind utility, and most need no JavaScript at all. In the four built-in themes every color comes with an <code>on-</code> color for the text on it, and automated tests measure each pair at WCAG AA contrast. The same markup works in Django templates, HTMX responses, Laravel Blade, Rails ERB, React JSX or plain HTML.',
    browse: 'Browse components',
    faqJsonLd: true,
    faq: [
      { q: 'Are all Frutjam components CSS-only?', a: 'Nearly all of them. Buttons, badges, cards, forms, alerts, accordions, tabs, popovers and most others work with HTML and CSS alone. Modals and drawers are native <code>&lt;dialog&gt;</code> elements, opened with one call such as <code>showModal()</code>. Filtering a combobox, running a countdown and showing toasts at runtime take a few lines of script, and <code>frutjam/js</code> and <code>frutjam/react</code> have optional helpers. Each component page says what it needs.' },
      { q: 'Do Frutjam components work with Django, HTMX, and Laravel?', a: 'Yes. Frutjam is framework-agnostic: a component is HTML with class names, so it works in any stack that outputs HTML, from Django templates, HTMX and Laravel Blade to Rails ERB and plain HTML. No React and no JavaScript framework required.' },
      { q: 'Are the components WCAG accessible?', a: 'Each component page says where it stands. Automated tests check every documented example in Chromium, Firefox and WebKit, in four themes, left to right and right to left, against WCAG 2.2 AA for contrast, focus and target size (1.4.3, 1.4.11, 2.4.7, 2.4.11, 2.5.8), and a page whose examples pass says so. The components use native HTML, such as <code>&lt;dialog&gt;</code> for modals and <code>&lt;details&gt;</code> for accordions, with ARIA where it is needed. Colors you add yourself are yours to check.' },
      { q: 'How do Frutjam components compare to DaisyUI?', a: 'Both are component libraries you use by class name with Tailwind CSS, so the fairest comparison is your own markup in each. What Frutjam 4 brings: every color has a named <code>on-</code> color for the text on it, automated tests check contrast, focus and target size against WCAG 2.2 AA in three browsers, an app shell lays out whole pages, a codemod upgrades 2.x projects, and Cherry, an MCP server for AI editors, has a free tier.' },
      { q: 'Do I need to install anything besides Tailwind CSS?', a: 'Just one line. Install with <code>npm i -D %(package)s</code> and add <code>@plugin "frutjam";</code> after <code>@import "tailwindcss";</code> in your CSS. No PostCSS plugin, no JavaScript config and no separate stylesheet, and Tailwind ships only the components your markup uses.' },
      { q: 'Can I use Frutjam components with React or Next.js?', a: 'Yes. Since Frutjam is CSS-only, you use components the same way in any stack — just apply the class names. For the few components that benefit from JavaScript control (modal open/close, toast, carousel), Frutjam ships optional React hooks (<code>frutjam/react</code>) that wrap native DOM calls with no extra dependencies.' },
    ],
  },
  docs: {
    intro: 'These docs take you from a fresh project to a themed, accessible interface. Start with <a href="%(install_url)s">Installation</a>: one line in your CSS with Tailwind CSS v4, a preset with UnoCSS, or a prebuilt stylesheet with neither. Then see how themes work, with CSS variables and one <code>data-theme</code> attribute. Colors are semantic OKLCH tokens, each with an <code>on-</code> color for the text on it, and automated tests measure the four built-in themes at WCAG AA contrast; colors you add yourself are yours to check. Configuration adds a prefix, scopes the tokens to an element, or keeps only the components you use.',
    browse: 'Browse the docs',
    start: [
      ['installation', 'Install the npm package and add two lines to your CSS. No JavaScript config, no PostCSS plugins.'],
      ['overview', 'Understand how Frutjam works alongside Tailwind CSS utilities, semantic component classes, and WCAG AA color tokens.'],
      ['themes', 'Apply a built-in theme or build your own with CSS variables and a single <code>data-theme</code> attribute.'],
      ['colors', 'Learn how the semantic color tokens work, and how each <code>on-{color}</code> text color pairs with its color.'],
      ['configuration', 'Set a prefix, scope tokens to a root element, cherry-pick components, or integrate alongside another CSS framework.'],
      ['migration', 'Coming from 2.x? One command rewrites the renamed classes, utilities and CSS variables.'],
    ],
    faq: [
      { q: 'Does Frutjam require Tailwind CSS v4?', a: 'No. With Tailwind, Frutjam needs version 4 and one line, <code>@plugin "frutjam";</code>. Without it, use the UnoCSS preset or import the prebuilt stylesheet, <code>frutjam/css</code>. Tailwind CSS v3 is not supported.' },
      { q: 'Is Frutjam free and open source?', a: 'Yes — the core Frutjam component library is free and open source (MIT licensed). Pro and Team plans add premium UI blocks, templates, and unlimited Cherry MCP requests for AI editor integration.' },
      { q: 'Can I use Frutjam without reading all the docs?', a: 'Yes. Install it, pick a theme, and start using component classes. The docs are reference material — you don\'t need to read them cover to cover. Most developers start with the <a href="%(SITE_FULL_URL)s%(btn_url)s" class="underline">button</a> or <a href="%(SITE_FULL_URL)s%(card_url)s" class="underline">card</a> component and explore from there.' },
    ],
  },
  blocks: {
    intro: 'Blocks are page sections assembled from Frutjam components: app and docs layouts, headers, heroes and pricing tables. Each one is self-contained HTML for a Django template, a Laravel Blade file, an HTMX page or a React component, and it takes on your active theme, so switching between light, dark or your own theme changes nothing in the markup. They are built for Tailwind CSS v4, and only the header\'s mobile menu needs a line of script.',
    browse: 'Browse blocks',
    about: {
      heading: 'What are blocks?',
      text: 'Blocks are larger, ready-made page sections built by composing Frutjam components together. Where a component is a single UI element (a button, a card, a badge), a block is a complete layout section — a hero, a pricing table, a site header — ready to copy and paste into your project.',
      points: [
        ['Copy-paste ready', 'Each block is self-contained HTML. Paste it into any Django template, Laravel Blade, HTMX page, or React component.'],
        ['Theme-aware', 'Blocks inherit your active Frutjam theme automatically — switch themes and all blocks update with no changes needed.'],
        ['No extra dependencies', 'Every block is built from Frutjam components and Tailwind CSS utilities, with nothing else to install. Only the header\'s mobile menu needs a line of script, to open its dialog.'],
      ],
    },
    faq: [
      { q: 'What is the difference between a block and a component?', a: 'A component is a single reusable UI element — a button, a card, a badge. A block is a complete page section that composes multiple components into a layout — a hero section, a pricing table, a site header with navbar and mobile drawer. Use components to build custom layouts; use blocks for fast page assembly.' },
      { q: 'Do blocks work with Django, HTMX, and Laravel?', a: 'Yes — blocks are plain HTML using Frutjam component classes. They work in any templating system: Django, HTMX, Laravel Blade, Rails ERB, Jinja2, or static HTML. No JavaScript framework, no build step beyond Tailwind CSS itself.' },
    ],
  },
  plugins: {
    intro: 'Plugins are separate packages for what CSS alone cannot do. Each one installs on its own and works in any stack, with or without Frutjam. The markdown editor turns a <code>&lt;textarea&gt;</code> into a markdown editor and leaves it the field your form submits.',
    browse: 'Browse plugins',
    about: {
      heading: 'What are plugins?',
      points: [
        ['Independent packages', 'Each plugin is its own npm package, with its own version. Install only the ones you use.'],
        ['Framework-agnostic', 'Plugins work with any stack — Django, HTMX, Laravel, React, or plain HTML. No framework-specific wrappers required.'],
      ],
    },
    faq: [
      { q: 'How do I install a Frutjam plugin?', a: 'Each plugin page has its installation steps. The markdown editor installs with <code>npm install markdown-text-editor</code>, or from a CDN with a <code>&lt;link&gt;</code> and a <code>&lt;script&gt;</code> tag.' },
      { q: 'Are plugins CSS-only?', a: 'No. The markdown editor is a script, because editing text needs one. Each plugin page says what it needs.' },
    ],
  },
};

/** An answer as plain text, for JSON-LD. */
export const plainText = (html: string) => html
  .replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#123;/g, '{').replace(/&#125;/g, '}').replace(/&amp;/g, '&');
