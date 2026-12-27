/**
 * The words of the home page (components/HomePage.astro), in English. Each
 * string is a key of src/data/i18n/<lang>.json; strings with markup are HTML.
 * Every claim here is one the docs and the tests back: check before adding
 * one.
 */

export interface HomeCard {
  title: string;
  /** HTML. */
  text: string;
  /** A path inside the site, or nothing for a card that is not a link. */
  href?: string;
}

export const HOME = {
  kicker: 'Open source, MIT licensed',
  title: 'A CSS-only component library for people who stopped enjoying class soup',
  lead: '65+ components you use by name: <code>btn</code>, <code>card</code>, <code>modal</code>. Most need no JavaScript, and in the four built-in themes every color comes with a text color that automated tests measure at WCAG AA contrast.',
  start: 'Get started',
  browse: 'Browse components',
  upgrade: 'Upgrading from 2.x',
  engines: 'Built for Tailwind CSS v4. Also runs on UnoCSS, or with no utility engine at all.',

  oneClass: {
    heading: 'One class, one component',
    text: 'The preview below is not a screenshot. It is the component, styled by the same stylesheet you install.',
  },

  waysIn: {
    heading: 'Three ways in',
    text: 'Pick the one that matches your project. Each gives you the same components.',
    ways: [
      ['Tailwind CSS v4', 'Add <code>@plugin "frutjam";</code> after <code>@import "tailwindcss";</code>. Tailwind ships only the components your markup uses.'],
      ['UnoCSS', 'Add <code>presetFrutjam()</code> from <code>frutjam/unocss</code>. It is generated from the same source as the Tailwind plugin, so the two cannot drift apart.'],
      ['Anything else', 'Import <code>frutjam/css</code>, or add a <code>&lt;link&gt;</code> tag: every component in one stylesheet, 38 KB gzipped.'],
    ] as Array<[string, string]>,
    guide: 'Installation guide',
  },

  whatsNew: {
    heading: 'What is new in 4.0',
    text: '4.0 is a redesign of the whole library. In short:',
    cards: [
      { title: 'Tokens and themes', href: '/docs/colors', text: 'Set a brand color and an 11-step scale follows, computed with <code>color-mix()</code> in OKLCH while the page runs. Every color has an <code>on-</code> color for the text on it, and a theme is one <code>data-theme</code> attribute, so a dark panel can sit inside a light page.' },
      { title: 'App shell', href: '/components/app-shell', text: 'A whole page in one component: header, sidebar, contents column and footer, with the sidebar as a drawer on phones, opened by the <code>popover</code> attribute and no script. This site is built with it.' },
      { title: 'Density', text: 'Every control that sits in a row with a button shares one height scale. <code>density-compact</code> and <code>density-comfortable</code> move a whole region one step down or up, and <code>density-touch</code> gives 44px controls with 16px text on phones.' },
      { title: 'Accessibility, tested', text: 'Automated tests check every documented example in Chromium, Firefox and WebKit, in four themes, left to right and right to left, against WCAG 2.2 AA for contrast, focus and target size. Each component page says whether it passes.' },
      { title: 'Little or no JavaScript', text: 'Accordions are <code>&lt;details&gt;</code>, dropdowns and popovers use the <code>popover</code> attribute, and modals and drawers are native <code>&lt;dialog&gt;</code> elements opened with one call. Only toasts, combobox filtering and countdowns take a few lines of script.' },
      { title: 'Right to left', text: 'Logical properties throughout, so a right-to-left page needs only <code>dir="rtl"</code>, and the tests run every example in both directions.' },
      { title: 'Upgrading from 2.x', href: '/docs/migration', text: '<code>npx %(package)s migrate</code> rewrites the renamed classes, utilities and CSS variables in your templates, JSX, Vue, Svelte, Astro and CSS, and <code>--check</code> lists what is left.' },
    ] as HomeCard[],
  },

  serverRendered: {
    heading: 'Especially good on a server-rendered stack',
    text: 'A component that needs no JavaScript has nothing to hydrate and nothing to re-initialise. A fragment HTMX swaps in is styled when it arrives, Turbo has nothing to tear down, and Django, Blade and ERB templates stay templates. In React or Vue they are class names, with no wrapper package to keep in step with your framework.',
  },

  around: {
    heading: 'Around the library',
    cards: [
      { title: 'Cherry MCP', href: '/products/cherry', text: 'Puts Frutjam\'s docs into Claude Code, Cursor or Copilot, so they write class names that exist. Free tier, no account needed.' },
      { title: 'Markdown editor', href: '/plugins/markdown-editor', text: 'A markdown editor that keeps your textarea, so validation, required fields and FormData keep working. Frutjam and Tailwind are not required.' },
    ] as HomeCard[],
  },

  faq: [
    ['Is it free?', 'Yes. The library is MIT licensed, commercial work included. The paid Pro and Team plans are for Cherry MCP and premium blocks, not for the components.'],
    ['Does it replace Tailwind?', 'No. It adds component classes that work next to Tailwind\'s utilities. It also runs on UnoCSS, or with no utility engine at all.'],
    ['Do I need JavaScript?', 'For most components, no. Modals and drawers open with a native dialog call; toasts, combobox filtering and countdowns take a few lines of script, and <code>frutjam/js</code> and <code>frutjam/react</code> have optional helpers.'],
    ['Does it work with React, Vue and Svelte?', 'Yes. Components are class names, so there is no wrapper package to keep in step with your framework, and optional React hooks are in <code>frutjam/react</code>.'],
    ['How big is it?', 'With Tailwind or UnoCSS, you ship only the components your markup uses. The prebuilt stylesheet with everything is 38 KB gzipped.'],
  ] as Array<[string, string]>,

  blog: { heading: 'From the blog', all: 'All posts' },

  open: {
    heading: 'Built in the open',
    text: 'Found a bug, want a component, or spotted a sentence in your language that reads badly? The translations are machine-made and most have not been checked by a native speaker, so corrections to them are among the most useful things you can send.',
    github: 'Contribute on GitHub',
    discord: 'Join the Discord',
  },
};

/** The live example under "One class, one component": code, not words. */
export const HOME_EXAMPLE = `<div class="grid gap-4">
  <div class="flex flex-wrap items-center gap-2">
    <button type="button" class="btn btn-primary">Save</button>
    <button type="button" class="btn btn-outline">Cancel</button>
    <span class="badge badge-warning badge-soft">Pending</span>
    <span class="badge badge-error">Failed</span>
  </div>
  <div class="alert alert-success alert-soft" role="status">Changes saved.</div>
</div>`;
