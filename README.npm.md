# Frutjam

CSS-only Tailwind CSS v4 component library, also usable with UnoCSS or no build step at all. 65+ accessible, copy-paste UI components — no JavaScript runtime, WCAG AA text contrast in the built-in themes, framework-agnostic.

**[frutjam.com](https://frutjam.com)** · [Components](https://frutjam.com/components) · [Docs](https://frutjam.com/docs) · [Cherry MCP](https://frutjam.com/products/cherry)

---

## Install

```bash
npm install -D frutjam
```

```css
@import "tailwindcss";
@plugin "frutjam";
```

That's it. All 65+ components available immediately.

### Without Tailwind

```js
import 'frutjam/css';          // every component, 30 KB gzipped
```

### With UnoCSS

```js
import { presetFrutjam } from 'frutjam/unocss';

export default defineConfig({ presets: [presetWind4(), presetFrutjam()] });
```

---

## CDN

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/frutjam/dist/frutjam.min.css" />
```

The file has every Frutjam class and none of Tailwind's own, such as `flex` or `p-4`. To use those too, paste the [snippet with Tailwind's browser build](https://next.frutjam.com/docs/installation#with-tailwinds-utilities).

---

## Usage

```html
<!-- Button -->
<button class="btn btn-primary">Get Started</button>
<button class="btn btn-outline">Cancel</button>

<!-- Badge -->
<span class="badge badge-success">Active</span>
<span class="badge badge-error badge-soft">Error</span>

<!-- Alert -->
<div class="alert alert-success">Saved successfully.</div>

<!-- Card -->
<div class="card">
  <div class="card-content">
    <h2 class="heading-lg">Title</h2>
    <p class="para">Content goes here.</p>
  </div>
</div>

<!-- Input -->
<input type="text" class="input" placeholder="Enter text...">

<!-- Modal: a native <dialog>, opened with one call -->
<button class="btn btn-primary" onclick="myModal.showModal()">Open</button>
<dialog id="myModal" class="modal">
  <div class="modal-content">
    <h3 class="heading-lg">Modal title</h3>
    <form method="dialog"><button class="btn mt-4">Close</button></form>
  </div>
</dialog>
```

---

## Plugin Options

```css
@plugin "frutjam" {
  prefix: fj;    /* fj-btn, fj-card, etc. */
  reset: true;   /* browser reset (default: true) */
}
```

---

## 🍒 Cherry MCP — Stop AI from hallucinating class names

Cherry is a free MCP server that gives Claude Code, Cursor, and VS Code accurate real-time Frutjam docs — no more invented class names.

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

[**Get Cherry →**](https://frutjam.com/products/cherry)

---

## Links

- [Full documentation](https://frutjam.com/docs)
- [All 65+ components](https://frutjam.com/components)
- [UI Blocks](https://frutjam.com/blocks)
- [Themes](https://frutjam.com/docs/themes)
- [GitHub](https://github.com/nezanuha/frutjam)
- [Discord](https://discord.gg/FvjytjQSSZ)

## License

MIT
