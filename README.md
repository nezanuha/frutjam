[![npm installs][npm_installs]](https://www.npmjs.com/package/frutjam)
[![Jsdelivr hits][jsdelivr]](https://cdn.jsdelivr.net/npm/frutjam)
[![Latest Release](https://img.shields.io/npm/v/frutjam.svg)](https://github.com/nezanuha/frutjam/releases)
[![License](https://img.shields.io/npm/l/frutjam.svg)](https://github.com/nezanuha/frutjam/blob/master/LICENSE)
[![Secured](https://img.shields.io/badge/Security-Passed-green)](https://snyk.io/test/github/nezanuha/frutjam)

---

# Frutjam: CSS-Only Tailwind CSS UI Component Library

**Frutjam** is a free, open-source Tailwind CSS v4 component library, and it works with UnoCSS or no build step at all. 65+ production-ready UI components with **no JavaScript runtime**, **WCAG AA text contrast** in the built-in themes, and a free **MCP server for AI editors** (Cherry). Works with any framework: React, Vue, HTMX, Django, Laravel, plain HTML.

🌐 **[frutjam.com](https://frutjam.com)** · 📦 **[npm](https://www.npmjs.com/package/frutjam)** · 🍒 **[Cherry MCP](https://frutjam.com/products/cherry)**

![Frutjam components: buttons, badges, a card, form controls and alerts, rendered in the light theme](https://cdn.frutjam.com/media/github/components.webp)

<details>
<summary><b>Themed with CSS variables, no rebuild</b></summary>

<br>

![The same button, badges and progress bar shown in the light, dark, blueberry and peachberry themes](https://cdn.frutjam.com/media/github/themes.webp)

Two palettes ship with the package, `light` and `dark` (also available as `snowberry` and `darkberry`). Switch with `data-theme="dark"` on any ancestor element, or follow the visitor's setting with `data-theme="system"`. Your own themes are a handful of OKLCH tokens: blueberry and peachberry above are two of the four ready to copy from [the themes page](https://frutjam.com/docs/themes).

</details>

---

## What is Frutjam?

Frutjam is a **CSS-only Tailwind CSS component library** built for Tailwind CSS v4. You install it as a Tailwind plugin, one line in your CSS, and instantly get 65+ accessible, copy-paste UI components: buttons, modals, drawers, tabs, toasts, carousels, tables, forms, and more.

Every component works with pure HTML and CSS. No JavaScript framework required. No build pipeline beyond Tailwind itself. Drop it into any stack and start building.

---

## Quick Install

```bash
npm install -D frutjam
```

```css
@import "tailwindcss";
@plugin "frutjam";
```

**That's it.** All 65+ components are available immediately. No imports, no config, no extra stylesheets.

### Not using Tailwind?

Frutjam works without it. Import the stylesheet and every component class is available, 30 KB gzipped:

```js
import 'frutjam/css';
```

UnoCSS users get a preset instead, so only the components you use are emitted:

```js
import { presetFrutjam } from 'frutjam/unocss';

export default defineConfig({ presets: [presetWind4(), presetFrutjam()] });
```

---

## Why Frutjam?

| | Frutjam | DaisyUI | Shadcn UI | Flowbite |
|---|---|---|---|---|
| No JavaScript runtime | ✅ | ✅ | ❌ React required | ⚠️ Some JS |
| Tailwind v4 native | ✅ | ⚠️ v3 + v4 | ⚠️ | ❌ |
| WCAG AA text contrast in built-in themes | ✅ Every color pair | ⚠️ | ⚠️ | ⚠️ |
| OKLCH color system | ✅ | ❌ | ❌ | ❌ |
| MCP server for AI editors | ✅ Cherry (free tier) | ✅ Blueprint (paid only) | ❌ | ❌ |
| Framework-agnostic | ✅ | ✅ | ❌ React only | ⚠️ |
| Copy-paste friendly | ✅ | ✅ | ✅ | ✅ |
| MIT license | ✅ | ✅ | ✅ | ✅ |

**The short version:** Frutjam is a Tailwind v4-native component library with WCAG AA text contrast in its built-in themes, an OKLCH color system, and a free MCP server for AI-assisted development.

---

## Key Features

- **No JavaScript runtime**: components are styled with CSS and built on semantic HTML: `<details>` for accordions, radio inputs for tabs, CSS `:has()` for interactive states. Modals and drawers use the native `<dialog>`, opened with one call such as `showModal()`, and the optional `frutjam/js` and `frutjam/react` helpers cover programmatic control. No hydration, no runtime.
- **65+ components**: buttons, modals, tabs, drawers, tooltips, carousels, cards, alerts, toasts, tables, forms, and more. All production-ready.
- **WCAG AA text contrast**: every color pair in the built-in themes (`--color-primary` / `--color-on-primary`) is hand-tuned in OKLCH to meet WCAG AA text contrast. Semantic HTML throughout.
- **Tailwind v4 native**: built as a Tailwind v4 plugin using `@plugin`. No legacy `tailwind.config.js`. OKLCH design tokens via CSS custom properties.
- **Framework-agnostic**: works with React, Next.js, Vue, Nuxt, Svelte, HTMX, Django, Laravel Blade, Astro, Rails, plain HTML, anything that outputs HTML.
- **Themeable**: swap themes with `data-theme="dark"`, or follow the visitor's system with `data-theme="system"`. Build custom themes in CSS with OKLCH tokens.
- **Treeshaken**: only the components you use are included. Tailwind's engine removes unused styles at build time.
- **CDN-ready**: no build step needed. Import directly from jsDelivr.

---

## 🍒 Cherry MCP: AI Editor Integration

Cherry is Frutjam's **free MCP server** that gives AI coding assistants accurate, real-time access to Frutjam component docs.

Without Cherry, AI assistants (Claude Code, Cursor, GitHub Copilot) hallucinate Tailwind CSS class names, inventing classes that don't exist. Cherry solves this by feeding your AI editor the exact Frutjam specs at the moment it needs them.

**Works with:** Claude Code · Cursor · VS Code · Windsurf · Zed · Cline · any MCP-compatible editor

```json
{
  "mcpServers": {
    "frutjam": {
      "command": "npx",
      "args": ["-y", "frutjam-cherry"]
    }
  }
}
```

[**Get Cherry MCP →**](https://frutjam.com/products/cherry)

---

## Components

65+ free, production-ready CSS-only Tailwind CSS components:

### Inputs & Forms
- [Button](https://frutjam.com/components/button)
- [Checkbox](https://frutjam.com/components/checkbox)
- [Radio](https://frutjam.com/components/radio)
- [Toggle](https://frutjam.com/components/toggle)
- [Input](https://frutjam.com/components/input)
- [Field](https://frutjam.com/components/field)
- [Dropzone](https://frutjam.com/components/dropzone)
- [Calendar](https://frutjam.com/components/calendar)
- [Textarea](https://frutjam.com/components/textarea)
- [Select](https://frutjam.com/components/select)
- [Range](https://frutjam.com/components/range)
- [Rating](https://frutjam.com/components/rating)
- [Combobox](https://frutjam.com/components/combobox)

### Layout & Navigation
- [Nav Link](https://frutjam.com/components/nav-link)
- [App Shell](https://frutjam.com/components/app-shell)
- [Sidebar](https://frutjam.com/components/sidebar)
- [Table of Contents](https://frutjam.com/components/toc)
- [Drawer](https://frutjam.com/components/drawer)
- [Menu](https://frutjam.com/components/menu)
- [Breadcrumb](https://frutjam.com/components/breadcrumb)
- [Tabs](https://frutjam.com/components/tabs)
- [Steps](https://frutjam.com/components/steps)
- [Footer](https://frutjam.com/components/footer)
- [Header](https://frutjam.com/components/header)
- [Join](https://frutjam.com/components/join)
- [Pagination](https://frutjam.com/components/pagination)

### Feedback & Overlay
- [Modal](https://frutjam.com/components/modal)
- [Toast](https://frutjam.com/components/toast)
- [Alert](https://frutjam.com/components/alert)
- [Banner](https://frutjam.com/components/banner)
- [Empty State](https://frutjam.com/components/empty-state)
- [Tooltip](https://frutjam.com/components/tooltip)
- [Popover](https://frutjam.com/components/popover)
- [Loading](https://frutjam.com/components/loading)
- [Skeleton](https://frutjam.com/components/skeleton)
- [Progress](https://frutjam.com/components/progress)
- [Radial Progress](https://frutjam.com/components/radial-progress)

### Data Display
- [Card](https://frutjam.com/components/card)
- [Table](https://frutjam.com/components/table)
- [Stat](https://frutjam.com/components/stat)
- [Badge](https://frutjam.com/components/badge)
- [Tag](https://frutjam.com/components/tag)
- [Avatar](https://frutjam.com/components/avatar)
- [Indicator](https://frutjam.com/components/indicator)
- [Status](https://frutjam.com/components/status)
- [Diff](https://frutjam.com/components/diff)
- [Timeline](https://frutjam.com/components/timeline)
- [Chat](https://frutjam.com/components/chat)

### Typography & Decoration
- [Rich Text](https://frutjam.com/components/rich-text)
- [Code Block](https://frutjam.com/components/code-block)
- [Hero](https://frutjam.com/components/hero)
- [Divider](https://frutjam.com/components/divider)
- [Kbd](https://frutjam.com/components/kbd)
- [Link](https://frutjam.com/components/link)
- [Mask](https://frutjam.com/components/mask)
- [Swap](https://frutjam.com/components/swap)
- [Countdown](https://frutjam.com/components/countdown)
- [Marquee](https://frutjam.com/components/marquee)
- [Carousel](https://frutjam.com/components/carousel)
- [Accordion](https://frutjam.com/components/accordion)
- [Collapsible](https://frutjam.com/components/collapsible)
- [Surface](https://frutjam.com/components/surface)

[**Browse all components with live previews →**](https://frutjam.com/components)

---

## Usage Examples

```html
<!-- Primary button -->
<button class="btn btn-primary">Get Started</button>

<!-- Outline button with badge -->
<button class="btn btn-outline">
  Notifications
  <span class="badge badge-primary">3</span>
</button>

<!-- Modal: a native <dialog>, opened with one call -->
<button class="btn btn-primary" onclick="myModal.showModal()">Open Modal</button>
<dialog id="myModal" class="modal">
  <div class="modal-content">
    <h3 class="heading-lg">Native dialog modal</h3>
    <p class="para">The browser handles focus and the Escape key.</p>
    <form method="dialog"><button class="btn mt-4">Close</button></form>
  </div>
</dialog>

<!-- Alert -->
<div class="alert alert-success">
  <p>Your changes have been saved.</p>
</div>

<!-- Card -->
<div class="card">
  <div class="card-content">
    <h2 class="heading-lg">Card title</h2>
    <p class="para">Card content goes here.</p>
  </div>
</div>

<!-- Input -->
<div class="flex flex-col gap-2">
  <label class="text-sm font-medium">Email</label>
  <input type="email" class="input" placeholder="you@example.com">
</div>

<!-- Badge variants -->
<span class="badge badge-primary">Primary</span>
<span class="badge badge-success badge-soft">Success</span>
<span class="badge badge-error badge-outline">Error</span>
```

---

## Accessibility

Frutjam is built with accessibility in mind:

- **Color contrast**: every color pair in the built-in themes is hand-tuned in OKLCH to meet the WCAG AA 4.5:1 contrast ratio for text
- **Semantic HTML**: native `<dialog>` for modals, `<details>` for accordions, `<nav>` for navigation, correct heading hierarchy
- **Keyboard navigation**: all interactive components are fully keyboard accessible
- **Screen reader support**: ARIA attributes included where native semantics are insufficient
- **Focus and motion**: visible focus rings on buttons and form controls; the carousel, marquee, progress, toast and tooltip animations respect `prefers-reduced-motion`
- **Verified by automated tests**: `scripts/wcag.test.mjs` renders every documented example in Chromium, Firefox and WebKit, in the four built-in themes, left to right and right to left, and checks text and non-text contrast (1.4.3, 1.4.11), focus visibility and focus not obscured (2.4.7, 2.4.11) and target size (2.5.8). It runs as `npm run test:full`, in CI on every pull request and before every release. A component page says "Meets WCAG 2.2 AA" only when its component passes all five.
- **Known gaps**: every documented component passes. `skeleton-text` is exempt from text contrast as decoration: its shimmer text is faint on purpose, so hide it with `aria-hidden="true"` and announce the loading state another way, as its example does (`KNOWN` in `scripts/wcag.test.mjs` records the reason). The tests cover the five criteria above in the documented examples, not every combination of classes or your own colors, and the loading and skeleton animations ignore `prefers-reduced-motion`. Check these against your design.

---

## Themes

```html
<html data-theme="darkberry">
```

```css
/* Define your own theme */
@layer theme {
  [data-theme="ocean"] {
    --color-primary: oklch(60% 0.2 220);
    --color-on-primary: oklch(98% 0.01 220);
    --color-base: oklch(15% 0.02 220);
    --color-on-base: oklch(92% 0.01 220);
  }
}
```

[**Explore themes →**](https://frutjam.com/docs/themes)

---

## Plugin Options

| Option | Default | Description |
|--------|---------|-------------|
| `prefix` | `""` | Prefix all Frutjam class names (e.g. `fj` → `fj-btn`) |
| `reset` | `true` | Include browser reset and element defaults |
| `root` | `":root"` | Remap CSS variable declarations to a custom selector |
| `logs` | `true` | Show build-time console output |
| `include` | `[]` | Include only specific components |
| `exclude` | `[]` | Exclude specific components |

---

## CDN (No Build Step)

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/frutjam/dist/frutjam.min.css" />
```

The file has every Frutjam class and none of Tailwind's own, such as `flex` or `p-4`. To use those too, paste the [snippet with Tailwind's browser build](https://next.frutjam.com/docs/installation#with-tailwinds-utilities).

---

## Framework Support

| Framework | Status |
|-----------|--------|
| HTML / Static sites | ✅ |
| React / Next.js | ✅ |
| Vue / Nuxt | ✅ |
| Svelte / SvelteKit | ✅ |
| HTMX | ✅ |
| Django | ✅ |
| Laravel / Blade | ✅ |
| Astro | ✅ |
| Ruby on Rails | ✅ |
| Any HTML output | ✅ |

| Build setup | How |
|-----------|--------|
| Tailwind CSS v4 | `@plugin "frutjam"`, tree-shaken |
| UnoCSS | `presetFrutjam()`, tree-shaken |
| Vite, Astro, Rails, plain CSS | `import 'frutjam/css'` |
| No build step | `<link>` the CDN file |

---

## Starter Projects

Working projects with Frutjam already wired up: clone and start building.

| Starter | Stack |
|---------|-------|
| [django-frutjam-starter](https://github.com/nezanuha/django-frutjam-starter) | Django 6, auth, dashboard, markdown CRUD |

---

## Documentation

- [Getting Started](https://frutjam.com/docs/overview)
- [Installation Guide](https://frutjam.com/docs/installation)
- [Configuration](https://frutjam.com/docs/configuration)
- [Theming](https://frutjam.com/docs/themes)
- [Colors](https://frutjam.com/docs/colors)
- [All Components](https://frutjam.com/components)
- [UI Blocks](https://frutjam.com/blocks)
- [Cherry MCP](https://frutjam.com/products/cherry)
- [Django starter project](https://github.com/nezanuha/django-frutjam-starter)

---

## Community

- [Discord](https://discord.gg/FvjytjQSSZ)
- [X / Twitter](https://x.com/FrutjamUI)
- [Write for Us](https://github.com/nezanuha/frutjam/issues/new?template=blog-pitch.yml)

---

## Contributing

See [CONTRIBUTING.md](.github/CONTRIBUTING.md) for the component, documentation and
translation workflows. The docs are published in 13 languages, and corrections
to the machine-translated pages are especially welcome.

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-component`
3. Commit your changes: `git commit -m 'Add my-component'`
4. Push: `git push origin feature/my-component`
5. Open a Pull Request

---

## License

MIT, free for personal and commercial use. See [LICENSE](LICENSE).

---

## ⭐ Star this repo

If Frutjam saves you time, a star helps others find it.

[![GitHub stars](https://img.shields.io/github/stars/nezanuha/frutjam.svg?style=social&label=Star&maxAge=2592000)](https://github.com/nezanuha/frutjam)

---

[jsdelivr]: https://badgen.net/jsdelivr/hits/npm/frutjam
[npm_installs]: https://badgen.net/npm/dt/frutjam
