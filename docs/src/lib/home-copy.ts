/**
 * The words of the home page (components/HomePage.astro), in English. Each
 * string is a key of src/data/i18n/<lang>.json; strings with markup are HTML.
 * Every claim here is one the docs and the tests back: check before adding
 * one. The live examples are code, not words, and stay in English.
 */
import { CATEGORY_COPY } from '@/lib/category-copy';

export interface Feature {
  /** A key of ICONS in components/HomePage.astro. */
  icon: string;
  title: string;
  /** HTML. */
  text: string;
  /** A path inside the site, or nothing for a feature that is not a link. */
  href?: string;
}

/** The DaisyUI answer is the components page's own: one place to keep it true. */
const daisy = CATEGORY_COPY.components.faq.find((f) => f.q.includes('DaisyUI'))!;

export const HOME = {
  title: 'A CSS-only component library for people who stopped enjoying class soup',
  whatsNew: 'What is new in 4.0',
  lead: '65+ components you use by name: <code>btn</code>, <code>card</code>, <code>modal</code>. Accessible colors are built in, and most components need no JavaScript.',
  start: 'Get started',
  browse: 'Browse components',

  numbers: {
    label: 'Frutjam in numbers',
    list: [
      ['65+', 'components'],
      ['38 KB', 'gzipped, with everything'],
      ['4', 'built-in themes'],
      ['3', 'browser engines tested'],
    ] as Array<[string, string]>,
  },

  oneClass: {
    heading: 'One class, one component',
    text: 'These are not screenshots. They are live elements, styled by the same file you install.',
    cards: [
      ['Use it by name', 'No wrapper, provider or import. Write <code>btn btn-primary</code> on the element you already know.'],
      ['Nothing to initialize', 'Alerts, badges and progress bars arrive with the page. There is no runtime waiting to hydrate them.'],
      ['Native underneath', 'This accordion is <code>&lt;details&gt;</code>, so the keyboard, screen readers and find-in-page work as the browser intends.'],
    ] as Array<[string, string]>,
  },

  colors: {
    heading: 'Eight colors, one naming rule',
    text: 'Learn <code>-primary</code> once and you know it for buttons, badges, cards and form controls. Soft and outline work the same way.',
    tabs: { buttons: 'Buttons', badges: 'Badges', alerts: 'Alerts', cards: 'Cards', forms: 'Forms' },
    styles: [['Solid', ''], ['Soft', 'soft'], ['Outline', 'outline']] as Array<[string, string]>,
    sizes: 'Sizes and shapes',
  },

  tryThem: {
    heading: 'Try them here',
    text: 'Every tile is the real component, and none of them needs a script.',
  },

  waysIn: {
    heading: 'Three ways in',
    text: 'Pick the one that matches your project. Each gives you the same components.',
    points: [
      'With Tailwind or UnoCSS, only what your markup uses is shipped',
      'Every build comes from the same source',
      'The full stylesheet is 38 KB gzipped',
    ],
    noBuild: 'No build step',
    then: 'Then write markup',
    guide: 'Installation guide',
  },

  stacks: {
    heading: 'The same component in every stack',
    text: 'The class names are the API, so only the syntax around them changes. Server-rendered pages have nothing to hydrate.',
    list: [
      ['Django', 'Drop it into a template.'],
      ['HTMX', 'A swapped fragment is styled when it arrives.'],
      ['Laravel', 'Blade components stay Blade components.'],
      ['Rails', 'Turbo has nothing to tear down.'],
      ['React, Vue', 'Class names, so no wrapper package.'],
      ['HTML', 'One link tag and you are writing markup.'],
    ] as Array<[string, string]>,
  },

  themes: {
    heading: 'One attribute changes the theme',
    text: 'The four built-in themes on one page, each on its own element. A dark panel can sit inside a light page with no second stylesheet.',
    scale: 'Set one color, get eleven',
    scaleText: 'Give a theme a brand color. The browser derives <code>primary-50</code> to <code>primary-950</code> from it with <code>color-mix()</code> in OKLCH, so a change shows at once, with no rebuild.',
    themesLink: 'How theming works',
    colorsLink: 'Read about colors',
  },

  features: {
    heading: 'What comes with it',
    text: 'The parts that are easy to promise and tedious to do.',
    list: [
      { icon: 'shield', title: 'Accessibility, tested', text: 'Automated tests check every documented example against WCAG 2.2 AA for contrast, focus and target size, in Chromium, Firefox and WebKit.' },
      { icon: 'contrast', title: 'Text color included', href: '/docs/colors', text: 'Every color has an <code>on-</code> color for the text on it, measured at AA contrast in all four built-in themes.' },
      { icon: 'palette', title: 'Four themes', href: '/docs/themes', text: 'Snowberry, darkberry, light and dark. Set one brand color and an 11-step scale follows.' },
      { icon: 'layout', title: 'App shell', href: '/components/app-shell', text: 'Header, sidebar, contents and footer in one component. The sidebar becomes a drawer on phones, without a script.' },
      { icon: 'density', title: 'Density', text: 'Make a whole region compact or comfortable with one class. <code>density-touch</code> gives 44px controls on phones.' },
      { icon: 'arrows', title: 'Right to left', text: 'Logical properties throughout. Set <code>dir="rtl"</code>; the tests run every example in both directions.' },
      { icon: 'code', title: 'Little or no JavaScript', text: 'Most components are HTML and CSS. Modals open with one native call; toasts and combobox filtering take a few lines.' },
      { icon: 'layers', title: 'Utilities still win', text: 'Components sit in a lower cascade layer, so <code>btn mt-4 w-full</code> does what you expect.' },
      { icon: 'blocks', title: 'Ready-made blocks', href: '/blocks', text: 'Docs and dashboard layouts, headers, heroes and pricing sections to start a page from.' },
      { icon: 'wand', title: 'A codemod for upgrades', href: '/docs/migration', text: '<code>npx %(package)s migrate</code> rewrites 2.x class names and lists what is left for you.' },
      { icon: 'globe', title: '13 languages', text: 'The documentation is translated, not only the menus.' },
      { icon: 'check', title: 'MIT licensed', text: 'Free for commercial work. No component sits behind a paid plan.' },
    ] as Feature[],
  },

  tools: {
    heading: 'Tools around the library',
    text: 'Optional, and useful on their own.',
    cherry: {
      title: 'Your AI editor, reading the real docs',
      text: 'Cherry is an MCP server for Claude Code, Cursor and Copilot. It looks up class names in the Frutjam docs instead of guessing them. It follows the stable release, not this beta.',
      link: 'Try Cherry MCP',
    },
    markdown: {
      title: 'A Markdown editor that keeps your textarea',
      text: 'It enhances the element that is already there, so validation, required fields and FormData keep working. Frutjam and Tailwind are not required.',
      link: 'Try the demo',
    },
  },

  library: {
    heading: 'The whole library',
    text: 'Pick a component to see its examples and code.',
    groups: [
      ['Actions and forms', 'Every control shares one height scale, so they line up in a row.', ['button', 'input', 'select', 'checkbox', 'radio', 'toggle', 'range', 'textarea', 'combobox', 'rating']],
      ['Navigation', 'From a tab strip to a whole site frame.', ['app-shell', 'nav-link', 'sidebar', 'menu', 'tabs', 'breadcrumb', 'pagination', 'steps', 'toc', 'link']],
      ['Overlays', 'Built on native dialog and popover.', ['modal', 'drawer', 'popover', 'tooltip', 'toast', 'collapsible', 'accordion']],
      ['Feedback', 'Say what is happening, in the right color.', ['alert', 'banner', 'badge', 'status', 'progress', 'radial-progress', 'loading', 'skeleton', 'empty-state']],
      ['Data display', 'For dashboards, feeds and docs.', ['table', 'stat', 'timeline', 'chat', 'avatar', 'tag', 'kbd', 'code-block', 'diff', 'countdown']],
      ['Layout and media', 'The frame around your content.', ['card', 'surface', 'hero', 'header', 'footer', 'divider', 'join', 'carousel', 'marquee', 'mask']],
    ] as Array<[string, string, string[]]>,
  },

  faq: [
    ['Is it free?', 'Yes. The library is MIT licensed, commercial work included. The paid Pro and Team plans are for Cherry MCP and premium blocks, not for the components.'],
    ['Does it replace Tailwind?', 'No. It adds component classes that work next to Tailwind\'s utilities. It also runs on UnoCSS, or with no utility engine at all.'],
    ['Do I need JavaScript?', 'For most components, no. Modals and drawers open with a native dialog call; toasts, combobox filtering and countdowns take a few lines of script, and <code>frutjam/js</code> and <code>frutjam/react</code> have optional helpers.'],
    ['Does it work with React, Vue and Svelte?', 'Yes. Components are class names, so there is no wrapper package to keep in step with your framework, and optional React hooks are in <code>frutjam/react</code>.'],
    [daisy.q, daisy.a],
    ['How do I change the colors and the radius?', 'Set CSS variables in a <code>[data-theme]</code> block. Set a brand color and its whole scale follows, in the browser, with no rebuild.'],
    ['How big is it?', 'With Tailwind or UnoCSS, you ship only the components your markup uses. The prebuilt stylesheet with everything is 38 KB gzipped.'],
  ] as Array<[string, string]>,

  blog: { heading: 'From the blog', all: 'All posts' },

  open: {
    heading: 'Built in the open',
    text: 'Found a bug, want a component, or spotted a sentence in your language that reads badly? The translations are machine-made and most have not been checked by a native speaker, so corrections to them are among the most useful things you can send.',
    github: 'Contribute on GitHub',
    discord: 'Join the Discord',
  },

  close: {
    heading: 'One line and you are writing markup',
    text: 'Install the package, add the plugin line, and every component is there.',
  },
};
