# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [4.0.0-beta.4] - 2027-01-02

The fourth 4.0 beta, on the npm dist-tag `next`: install it with `npm install frutjam@next`. It adds components for forms, text roles and a few utilities. No Frutjam class is renamed or removed, so a project with a build step has nothing to migrate from beta.3. If your page links `frutjam.min.css`, read the next section.

### Changes for CDN users

- **`frutjam.min.css` has Frutjam's classes only.** It also carried some of Tailwind's utilities, whichever ones this repository happened to use. Now it has every component and every utility of Frutjam, such as `text-muted`, `rounded-box` and `glass`, and none of Tailwind's: `flex`, `p-4`, `gap-4` or `bg-primary` do nothing without Tailwind. Classes behind a breakpoint or a state, such as `lg:btn-lg`, are gone from it too; they need the Tailwind plugin. The file is 41 KB gzipped, where it was 52 KB. `frutjam/css/full` is the same file. The plugins, `frutjam/css` and the single component files are unchanged.
- **For Tailwind's utilities on a page without a build step, load Tailwind's browser build next to it.** The [installation page](https://next.frutjam.com/docs/installation#with-tailwinds-utilities) has a snippet to paste. Use all of it: the script alone changes the color of Frutjam's borders and knows neither its colors nor its dark themes.

### Added

- **Text roles for titles and values**: `para-lead` (17px, muted) for the paragraph under a title, `para-label` (14px, weight 500) for the name of a field or a value, and `para-eyebrow` (12px, spaced capitals in the primary color) for the line above a title. Each has its own variables, such as `--lead-size`.
- **`--font-body` and `--font-heading`**: set one or both in a theme to change the font of its text and its headings, `rich-text` included, also where the theme covers only part of a page. Nothing changes without them.
- **Utilities for a finished page**, documented on a page of their own: `glass` for a see-through surface over a picture, `bg-grid` and `bg-dots` for a faint pattern behind a section, and `focus-ring` to give an element of your own the ring every control has.
- **`btn-glass`**: a button for over a picture or a video. Its label keeps 4.5:1 contrast over black and over white.
- **`breadcrumb-{color}`**: sets the current page apart from the links before it, in any of the eight colors.
- **`btn-loading`**: a spinner takes the place of a button's icon, or comes before its label, and the button takes no clicks. The label stays readable. With reduced motion the spinner is slow.
- **`alert-xl`, `header-md`, `tag-dashed` and `tag-ghost`** complete the sizes and styles that other components already had.
- **`field` and `fieldset`**: a label, a control, a hint and an error as one block of a form. `field-error` shows by itself when the browser finds the value invalid, after the visitor has left the control or tried to submit, or when the control has `aria-invalid="true"`. Inside a `field` the control turns red on the same terms; outside one nothing changes.
- **`input-prefix`, `input-suffix` and `input-addon`**: text that belongs to the value of an `input`, such as a currency or a unit, and a filled segment at either end, which can also be a button or a select. They go in an `input` used as a wrapper, whose docs now cover icons, keyboard hints and buttons too.
- **`dropzone`**: a large file input that takes a click, the keyboard or a dropped file anywhere in the box, and shows the name of the chosen file, without a script. `dropzone-active` is the look while a file is dragged over it. The input page now documents the plain file input too.
- **`input-otp`**: a one-time code as one `input` that looks like a row of cells, so pasting and the code a phone offers work, without a script. `--otp-length` sets the number of cells.
- **`calendar`**: Frutjam's look for the [Cally](https://wicky.nillia.ms/cally/) calendar, a web component for picking a date or a range. Its docs page also covers the native date and time inputs and a date picker in a popover.

### Fixed

- **The focus ring of date and time inputs in Safari.** An `input` of type `date`, `time`, `datetime-local`, `month` or `week` had no ring there, only a tint on the day or hour being edited, because Safari puts the focus on that part and not on the field. The field shows the ring now, also inside an `input` wrapper.
- **The arrow of a `select` in a right-to-left page** was on the right, over the start of the text. It is at the end, on the left.

## [4.0.0-beta.3] - 2027-01-01

The third 4.0 beta, on the npm dist-tag `next`: install it with `npm install frutjam@next`. No further renames or default changes are planned before 4.0.0. If one turns out to be unavoidable, it will be listed here with a codemod update. Run `npx frutjam@next migrate` once more if you come from an earlier beta.

### Breaking changes

- **`dark:` follows the theme's color scheme, not its name.** It applied in themes named `dark`, `darkberry` and `frutjam-classic-dark`; now it applies inside any theme that sets `--scheme-color: dark`, also one written only in CSS, so `dark:` classes start to work in a dark theme of your own. It no longer applies in a light theme nested in a dark one. `not-dark:` is its exact opposite. On the element that itself carries the `data-theme`, and in Firefox before 151 and Safari before 18, CSS can only go by the name: list your dark themes in the new `dark-themes` option for those. The codemod reports a `[data-theme]` rule with `color-scheme: dark` but no `--scheme-color`. Without a `data-theme` a page stays light. With the UnoCSS preset, `dark:` followed a `.dark` class and ignored the theme; it now follows `data-theme` like the other builds.
- **The title of an `accordion-flush` has weight 500**, like that of every accordion, and a class on the `summary` can change it. It was 400 and stayed 400 with a `heading-md` or `font-semibold` on it; without `accordion-flush` it stayed 500. `font-normal` gives the old look.
- **An `alert` fills its row**, like the paragraphs around it. It was as wide as its text, so a notice at the top of a page ended somewhere in the middle. In a flex row and in a `toast` it is still as wide as its text. `w-fit` gives the old look.
- **`header-content` has the app shell's gutter at its sides**, 24px and 16px on a phone. It was 64px on a desktop, so a logo lined up with neither a sidebar nor a column. On a page laid out in a `wrapper`, put the same class on it: `header-content wrapper-xl` has the wrapper's padding and width. `wrapper-full` gives the old padding.
- **`prose-frutjam` is gone: `rich-text` takes its place**, and the text looks different. `prose-frutjam` colored Tailwind's typography plugin; `rich-text` needs no plugin and has its own sizes and spacing. The codemod turns `prose prose-frutjam` into `rich-text max-w-prose` and `prose-sm` and `prose-lg` into `rich-text-sm` and `rich-text-lg`, and lists `prose-invert`, `prose-xl`, `prose-2xl` and the `prose-headings:` kind of variant. Plain `prose` is the plugin's own class and stays as it is. The [migration guide](https://next.frutjam.com/docs/migration#prose-frutjam-and-rich-text-side-by-side) shows both side by side, and the few lines of CSS that keep the old look. The `typography` key of `include` and `exclude` is gone with it.
- **Corners go by role.** Everything of one kind has the same corners: 8px on a control, 12px on a surface and 14px on an overlay. `card`, `table` and `menu` go from 16px to 12px, `popover-content`, `combobox-list` and the open `select` list from 8px to 12px, `modal-content` from 16px to 14px, and the top of a `drawer-bottom` from 8px to 14px. `badge` is fully round, like `tag`: `badge-rounded` gives it soft corners (8 to 12px by size) and `badge-square` keeps 8px, both as before. For an old corner, put a Tailwind class on the element: `rounded-2xl` is 16px and `rounded-field` 8px.
- **`btn-plain`, `tooltip-left` and `tooltip-right` are gone**, and the codemod rewrites them. `btn-ghost` is `btn-plain` with a light tint on hover and press. `tooltip-start` and `tooltip-end` are the same sides in a left-to-right page and mirror in a right-to-left one.
- **`kbd`, `stat-value` and `avatar-group` lose their dated details.** A `kbd` has a 1px edge all round, without the 3px bottom edge (`border-b-3` puts it back). `stat-value` has the weight of a heading, 600, not 700 (`font-bold`). In an `avatar-group` each avatar covers a fifth of the one before it, not a quarter, so initials stay clear of the edge, and avatars of different sizes are centered on one line instead of hanging from the top. `--avatar-group-overlap` sets the share: `0.25` is the old one.
- **Text in a `table` is 14px**, the size of its header row, of `table-md` and of the controls; it was 16px. `table-md` is the default now, as its docs always said. For 16px, put `text-base` on the table.
- **Text typed in an `input` or a `textarea` has weight 400**, like a `select` and the text around it; it was 500. The label is what should stand out. A field with no width of its own gets a little narrower, as its width follows the text. For the old weight, put `font-medium` on the field. The button of a file input keeps weight 500.
- **`navbar` is gone, with `navbar-list`, `navbar-start`, `navbar-center`, `navbar-end`, `navbar-top`, `navbar-middle` and `navbar-bottom`.** It was a flex row or column around a list, and styled none of the links. In a header, `header-start`, `header-center` and `header-end` place the list; elsewhere Tailwind's `flex gap-1` does, or `menu` for a vertical list. The links take the new `nav-link`. The codemod lists each `navbar` class and changes none, as the markup changes shape: the [migration guide](https://next.frutjam.com/docs/migration#navbar-before-and-after) shows the three patterns before and after.
- **The steps `50` to `950` of a role color have a fixed lightness.** They were shares of white and black mixed into the color, so `primary-700` of a pale brand was still pale and `primary-300` of a dark one still dark. Now each step has the same lightness for every color and in every theme, keeps the color's hue, and `500` is still the color itself. In the built-in themes most steps are now lighter and keep more of the color, and `600` and `700` of `warning` are darker. Role text, soft fills, role edges and the focus ring read these steps, so they shift with them. `--palette-shade-light-color` and `--palette-shade-dark-color` are gone, as nothing is mixed with them; the codemod reports them. To change one step, set it in the theme. The `base-*` steps and the `frutjam-classic` palette are as they were.
- **A nested theme takes its missing colors from its own primary, not from the theme around it.** A `[data-theme]` that set only some colors inherited the others from the page, light text on a dark page included. Set the colors you want to share in both themes.
- **`header` is on layer 40, not 999**, like the app shell header, so Tailwind's `z-50` lifts something over it and an open popover lies over it. A `tooltip` is on the top layer (1020, was 50), a `toast` over a modal (1010, was 1000) and `modal` on the drawer's (1000, was 999). To put a header back, use `z-999` or set `--z-header`.

### Added

- **`data-theme="system"`**: Snowberry, or Darkberry for a visitor whose system is set to dark, without a script. It is in every build: both plugins, the CDN files and the UnoCSS preset.
- **`dark-themes`**, a plugin option with the names of your own dark themes, for `dark:` on the element that carries the `data-theme` and for browsers without style queries: `@plugin "frutjam" { dark-themes: ocean, acme-dark; }`, or `darkThemes` in a PostCSS config and in `presetFrutjam()`. The [themes page](https://next.frutjam.com/docs/themes#when-to-list-a-theme) says when you need it.
- **`--radius-box` and `--radius-overlay`**, beside `--radius-field`: the corners of a surface (12px) and of an overlay (14px), 3 and 3.5 times the theme's `--border-radius`, with the utilities `rounded-box` and `rounded-overlay`. Set one in a theme to change every component of that role.
- **`nav-link`**: one link of a site's navigation, for a header or any row of links, on an `<a>` or a `<button>` that opens a menu. Quiet text on a 32px target, a tint under the pointer, a focus ring, and the page marked `aria-current="page"` in the selected tint.
- **A theme from one brand color.** `--color-primary` alone makes a theme, with `--scheme-color: dark` for a dark one. The page, the text and the grays take a trace of its hue, secondary and accent are the brand with its hue turned, and the status colors are the built-in ones. A color without an `--color-on-*` gets black or white text, whichever stands out more, so it always reaches 4.5:1; it used to take the color of the text around it. `scripts/brand.test.mjs` measures 16 brand colors, light and dark, in Chromium, Firefox and WebKit. In Firefox it needs version 134; the built-in themes work from 128.
- **Layer tokens**: `--z-header`, `--z-popover`, `--z-overlay`, `--z-toast` and `--z-tooltip` say what lies over what. Use one for an element of your own with `z-(--z-header)`.
- **Motion tokens**: every transition reads `--motion-fast` (120ms, for color and tints), `--motion-medium` (200ms, for what opens or turns) or `--motion-slow` (300ms, for drawers), and `--motion-ease`. Components used nine different durations from 75 to 350ms. With `prefers-reduced-motion` one rule sets the three to `0ms`, in a theme with its own durations too.
- **`npm run test:visual`** (for contributors) draws every documented example with the last release and with the working tree, in light and dark, left to right and right to left, and writes a page with the pictures that differ.

### Fixed

- **`frutjam/postcss` loads from npm.** It reads the library's source, which the package has not contained since 2.0.0, so every installed copy stopped with `ENOENT`. The package now has `src/` again, and is 85 kB larger to download. `@plugin "frutjam"` was never affected.
- **Loaders and skeletons follow `prefers-reduced-motion`.** They kept their full speed. `loading` now turns slowly, as a loader that stands still says nothing, and `skeleton` stands still. The bouncing, pinging and fading examples on the status and marquee pages use `motion-safe:`.
- **Badge: `badge-square` and `badge-circle` are 1:1 at every size.** With a size class, `badge-square` shrank to a dot of 2 to 12px, and one character in a `badge-circle` made an oval. Both are now at least as wide as they are tall, for a character or an icon. An empty badge is still a dot.
- **Chat: `chat-end` reaches the right edge.** In a row wider than the message, the free space went to the avatar's column, so a sent message sat away from the edge, or near the left one. It now goes to the message's column, as in `chat-start`.

## [4.0.0-beta.2] - 2026-12-27

The second 4.0 beta, on the npm dist-tag `next` like the first: install it with `npm install frutjam@next`.

### Added

- **Rich text**: `rich-text` styles long-form HTML that has no classes, such as Markdown, MDX and CMS output: `h1` to `h6` at the sizes of `heading-1` to `heading-6` (in em of the text, with their leading and tracking tokens), links underlined in the primary text color, inline code, `kbd`, code blocks, lists with markers in the subtle text color, quotes, rules, tables, images and captions. The blocks are spaced evenly, with more room above a heading than below it. Only elements without a class attribute are styled, so a `btn` or a `table` keeps its own look inside rich text. `not-rich-text` turns it off for an element and everything inside it, the inside of a `code-block` is left alone, and a `rich-text` inside either turns it back on, so an example renders as it would on its own page. `rich-text-sm` (14px) and `rich-text-lg` (18px) scale the whole column. It needs no typography plugin, follows the theme without an invert class, mirrors under `dir="rtl"`, and keeps normal letter spacing for headings in Arabic script.
- **Code block**: `code-block` frames code, with an optional `code-block-header` (`code-block-title` and `code-block-actions`), an optional `code-block-preview` on a faint hatch for the rendered example, and `code-block-code` on the `pre`, which scrolls sideways on its own and reads left to right in a right-to-left page. `code-block-lines` numbers each `code-block-line` in CSS, so the numbers are never selected or copied. The syntax colors are theme tokens, `--color-code-comment`, `-keyword`, `-string`, `-number`, `-function`, `-tag`, `-attribute` and `-punctuation`, each set to a role's text color or a text tier and with a `text-code-*` utility, so highlighted code keeps 4.5:1 in every theme.
- **Card: `card-horizontal` and `card-vertical`.** `card-horizontal` puts a figure beside the content instead of above it. A first figure takes the inline start and is rounded on that side, a last one the inline end, and both mirror in a right-to-left page; the card's own corners rounded only the figure's top or bottom, the wrong pair in a row. `sm:card-horizontal` stacks on phones and lays out side by side from that width, and `card-vertical` turns a horizontal card back into a column, as in `card-horizontal max-sm:card-vertical`.
- **Themed scrollbars**: the app shell's sidebar and aside, the sidebar, code blocks and the combobox list, which already had thin scrollbars, draw them in the strong line color on a clear track instead of the browser's gray, and so does anything that scrolls inside `rich-text`. For a panel of your own, Tailwind's `scrollbar-thin` (4.3 and later) makes it thin.

### Fixed

- **App shell: the aside no longer covers the footer.** At the end of a page the sticky aside slid over the footer. Its column now runs beside the footer, like the sidebar's.
- **App shell: nothing scrolls into view under the sticky header.** Only an element with an `id` in the main column stopped below the header when a link pointed to it; a link that Tab reached above the fold went under the header (WCAG 2.4.11). The offset is now `scroll-padding` on the document, so anchor links, Tab and find in page all stop below the header.
- **Modal, drawer and popover: opening moves focus in.** They turned visible through a transition, and a transition to visible is still hidden at its start, so as one opened, its `autofocus` field, or a field that a script focused right after `showModal()`, could not take focus. Focus stayed on the page behind, and the next Tab left the dialog (WCAG 2.4.3). They are now visible the moment they open, and still fade or slide out as they close. WebKit, Safari's engine, does not autofocus in a dialog that stays rendered while it is closed, even without Frutjam: the modal left nothing focused and the drawer left focus on the button that opened it. So in WebKit only, a closed modal or drawer is not rendered: it opens with focus inside, and closes at once instead of fading or sliding out. Chrome, Edge and Firefox keep the closing animation.
- **Lists: a paragraph or a list in a list item is no longer fainter than the item.** Paragraphs and lists take the body color, a share of the color around them, so a paragraph in a list item, or a nested list, took that share twice (64% of the text color instead of 80%). They now inherit the item's color; an element in the item that sets its own color still gives its paragraphs the usual share of it.
- **Collapsible: the peek overlay no longer blocks what peeks through.** `collapsible-overlay` covered the whole preview, so links, tabs and text under the fade could not be clicked or selected. Only the overlay's content (the trigger) takes the pointer now; clicking the faded text no longer opens the collapsible.
- **Collapsible: wide content scrolls instead of being cut off.** A long line of code or a wide table in `collapsible-content` stretched its wrapper past the collapsible and was clipped. The wrapper now shrinks to the collapsible, so the content's own scrolling works.
- **Migrate: the version and prefix come from the paths you give it.** `npx frutjam migrate apps/web` read the prefix from every stylesheet under the current directory, so a prefix set elsewhere in a monorepo was applied to an app without one, and the version was looked up from the current directory only. Both now come from the lockfile, `package.json` and stylesheets nearest to the paths (the whole project when the paths hold no stylesheet), a plain `@plugin "frutjam";` counts as no prefix, and stylesheets that disagree are reported instead of one being picked.

## [4.0.0-beta.1] - 2026-12-16

Frutjam 4.0. Every change that can break a 2.x project is listed under **Breaking changes**, with the details in the sections after it.

**There is no Frutjam 3.0.** The `3.0.0` on npm is 2.x code, published by mistake on 2026-05-02 and deprecated since. npm never lets a version number be used twice, so the redesign is 4.0. A project with `frutjam@3.0.0` installed is on 2.x: move it to 4.0 like any 2.x project, and the codemod treats it as one.

**This is a beta.** It is published to the npm dist-tag `next`, so `npm install frutjam` still installs 2.x. Install it with `npm install frutjam@next`, and run the codemod as `npx frutjam@next migrate`: a range such as `frutjam@4` matches no prerelease, so the `@4` commands below work only once 4.0.0 is out. The 4.0 documentation is at https://next.frutjam.com during the beta; frutjam.com documents 2.x until 3.0.0.

### Upgrading from 2.x

Most of the breaks are renames, and a codemod makes them. Run it from the project root before you install 4.0, so it can tell from your lockfile that the project is still on 2.x:

```sh
npx frutjam@4 migrate --dry-run   # print the changes as a diff, write nothing
npx frutjam@4 migrate             # rewrite the files
npm install frutjam@4
npx frutjam migrate --check       # list any 2.x name left with file:line, exit 1 (for CI)
```

It rewrites class names, utilities and CSS variables in HTML, Django, Jinja, Twig, Blade and ERB templates, JSX, TSX and JavaScript, Vue, Svelte, Astro, CSS (selectors, `@apply` and `var()`) and the code in Markdown and MDX, and reads your class prefix (`prefix: fj`) from your stylesheet. Files git ignores are skipped. What it cannot be sure of it lists for you to check and never guesses: a class built at run time, a string that may be a class list, a comparison with a 2.x name, a class in a CSS module, a name in prose. Some 4.0 names are 2.x names with a new meaning (`text-base`, `neutral-50` to `neutral-950`, `mask-circle`, `alert-rounded`, `badge-rounded`, `btn-rounded`): those are touched only in a project still on 2.x, so a second run, or a run on a 4.0 project, leaves them alone. If 4.0 is already installed, add `--from 2`. `--skip <family>` leaves a family of renames out (`--families` lists them), and `--help` lists the rest. The [migration guide](https://frutjam.com/docs/migration) lists every renamed name.

What the codemod cannot change is how things look: smaller controls, the new palette, card shadows, the sidebar. Each entry below says how to get the 2.x look back.

**2.x support**: Frutjam 2.x gets bug fixes only, and no new features, until a date announced with the 4.0.0 release. After that it gets no further releases.

### Breaking changes

Renamed or removed, and rewritten by the codemod:

- **`text-base` is Tailwind's 1rem font size again**, not a color. The default text color is `text-on-base`. The codemod lists every `text-base` for you to check, as it cannot know which one you meant.
- **`neutral-50` to `neutral-950` are Tailwind's gray palette again**, which 2.x replaced. Neutral is a role only (`bg-neutral`, `btn-neutral`, `text-on-neutral`, `neutral-soft`), and the themed grays are `base-50` to `base-950`: the codemod rewrites `bg-neutral-200` to `bg-base-200`, `--color-neutral-200` to `--color-base-200` and so on. The two are close, not identical, and a `dark:` variant is listed rather than rewritten.
- **The mask shapes are `mask-shape-*`**: `mask-circle` is Tailwind's radial mask, so all nine shapes moved (`mask-heart` is `mask-shape-heart`). `mask`, `mask-half-1` and `mask-half-2` keep their names.
- **One shape vocabulary**: `alert-rounded` and `badge-rounded` were fully round and are now `alert-pill` and `badge-pill`, while `-rounded` means softer corners; `checkbox-rounded` is `checkbox-circle`; `radio-rounded` is `radio-circle`; `tag-square` is `tag-rounded`. `btn-rounded`, which did nothing, now gives 12px corners: the codemod lists it.
- **`rate` is `rating-item`, and the color is set once on the rating**: `rate-primary` on every star becomes `rating-primary` on the `rating`. `--color-rate` and `--color-rate-empty` are `--color-rating` and `--color-rating-empty`.
- **Six classes renamed**: `surface-1` and `surface-2` are `surface-soft` and `surface-strong`, `stat-desc` is `stat-description` (full words, like `empty-state-description`), `combobox-item-active` is `combobox-active`, and `is-collapsible-open` and `is-collapsible-close` are `collapsible-when-open` and `collapsible-when-closed`.
- **Removed**: `input-outline`, which did nothing; `table-zebra-rows`, a copy of `table-zebra`; and `para-2xl` to `para-9xl` (use a `heading-*` size or Tailwind's `text-2xl` and up; `para-xs` to `para-xl` stay).
- **CSS variables have one naming scheme**: the ones you may set on an element are `--{component}-{property}` (`--card-content-padding` is `--card-padding`, `--radial-progress--value` is `--radial-progress-value`, `--peek-height` is `--collapsible-peek-height`), colors are slots named `--color-{component}` (`--avatar-bg` is `--color-avatar`, `--chat-bubble-bg` is `--color-chat-bubble`), and everything else is private, `--_{component}-{property}` (`--btn--h` is `--_btn-height`), and may change in any release. `radial-progress` no longer reads `--value`, `--thickness` or `--size`.

Changed without a rename (details under Changed):

- **Controls are smaller**, 36px by default, and every control of a size is the same height.
- **New default palette** in `snowberry` and `darkberry`; the deprecated `frutjam-classic` theme restores the 2.x colors for now.
- **`base-500` is a mid gray**, not the page color.
- **A bare `border` draws the line color** when the reset is on.
- **A `card` has a shadow** by default.
- **Hover, focus ring, disabled and transitions changed on every control**, and CSS that restyled buttons through their custom properties has new names to set.
- **Shapes**: the radio is round by default, `radio-square` and `checkbox-square` have 4px corners, and `alert-rounded` and `badge-rounded` are no longer fully round.
- **Interactive ratings keep 24px targets**: a half rating made of radio inputs draws its stars at least 48px, and `rating-xs` and `rating-sm` space their radio stars 24px apart. Display ratings keep their sizes.
- **Headings are semibold**, with tracking and a line height per size.
- **`sidebar` no longer positions or sizes itself**.
- **`modal-slide-start` and `modal-slide-end` follow the writing direction**.

### Added

- **`npx frutjam migrate`**: the 2.x to 4.0 codemod described under Upgrading from 2.x, driven only by `packages/migrate/rename-map.json`, which also writes the tables of the migration guide and the shapes page.
- **Shape modifiers that complete the set**: `input-rounded` sits beside `btn-rounded`, `tag-pill` names the tag's default, and `rounded-field` is the theme's control radius (`--radius-field`) as a utility.
- **`combobox`, the wrapper class**: it positions the list, carries `combobox-open`, and takes the color: `combobox-primary` to `combobox-error`, and the new `combobox-neutral`.
- **State classes are real utilities**: `collapsible-open`, `drawer-open`, `tooltip-open`, `swap-on`, `swap-off`, `swap-active`, `swap-indeterminate`, `combobox-open` and `combobox-active` were only selectors. They now take your prefix and editors suggest them.
- **The JavaScript and React helpers take your prefix**: `createTabs(el, panels, { prefix: 'fj' })`, `createCombobox(el, { prefix })`, `useTabs(0, { prefix })`, `useCombobox({ items, prefix })` and the rest write `fj-tab-active`, `fj-combobox-open` and so on, and `classNamer(prefix)` is exported for your own code.
- **Documented public CSS variables**: `--card-padding`, `--avatar-size`, `--header-height`, `--chat-bubble-radius`, `--btn-padding-inline`, `--surface-padding`, `--carousel-gap`, `--marquee-gap` and `--marquee-duration`, `--toast-width`, `--collapsible-peek-height` and `--collapsible-peek-max-height`, `--radial-progress-value`, `-thickness` and `-size`, `--toc-indent` and the `--app-shell-*` sizes, each on its component's page.

- **Semantic color tokens**: surfaces (`canvas`, `base-raised`, `base-sunken`), interaction fills (`base-hover`, `base-pressed`, `base-selected`), two text tiers (`on-base-muted` for secondary text, `on-base-subtle` for placeholders and helper text), borders (`line` for decorative edges, `line-strong` for control edges), the focus `ring`, and a text-safe `{role}-text` for every color. The ones used most in markup have short utilities: `bg-canvas`, `bg-raised`, `bg-sunken`, `text-muted`, `text-subtle`, `border-line`, `border-strong` and `divide-strong`, `bg-base-hover`, `bg-base-pressed`, `bg-base-selected` and `ring-ring`. Each is registered for its own utility only, so there is no `bg-muted` or `text-raised`, and none of them is a Tailwind name. `text-{role}` is the text-safe color itself (`text-primary` reads `--color-primary-text`), and `border-{role}-strong` and `divide-{role}-strong` draw a role's 3:1 edge (`--color-{role}-line`), while `border-{role}` stays the role color, like `bg-{role}`. They are derived from your theme's own colors, so a custom theme gets them without doing anything, and a theme can set any of them directly.
- **An elevation scale**: `--elevation-raised` for surfaces on the page, `--elevation-floating` for anything anchored to a control, and `--elevation-overlay` for what sits above the page, with the utilities `shadow-raised`, `shadow-floating` and `shadow-overlay`. In light themes they are soft shadows tinted with your text color. A black shadow barely shows on a dark page, so in dark themes each level adds a 1px top highlight and a dark hairline around the surface, and its shadow is far stronger. `snowberry` and `darkberry` set tuned values, a custom theme gets derived ones, and a theme can set its own.
- **A control size scale and density**: every control that sits in a row with a button takes its height from one scale, `--size-field-xs` to `--size-field-2xl` (28, 32, 36, 40, 44 and 48px), with a text size for each step in `--text-field-*` (12 to 18px). Padding, icons and line height follow the text size. `density-compact` and `density-comfortable` shift every size one step down or up for an element and everything in it; `density-touch` is 44px at md with text never under 16px, so iOS does not zoom into a focused field. Density is opt-in: put touch behind a variant (`max-md:density-touch`, `pointer-coarse:density-touch`) to use it on phones only. Controls share `--radius-field` for their corners, and `input-pill` rounds an input's ends to sit beside `btn-pill`.
- **State from ARIA as well as classes**: every selected, current, open and disabled style now also answers the attribute a screen reader reads, and renders exactly as the class does. `btn-active` = `aria-pressed="true"` = `aria-expanded="true"` = `aria-current` = a checked `btn` input. `menu-active` = `aria-current` (any value but `"false"`) = `aria-selected="true"` on a `menu-item`. `tab-active` = `aria-selected="true"` = a checked radio `tab`, for the label, the `tabs-*` indicator and the `tab-content` it shows. A `collapsible` opens from `collapsible-open`, `[open]`, a checked toggle or a `collapsible-title` with `aria-expanded="true"`, and so do its arrow and `collapsible-when-open`/`-when-closed`. `swap-active` = `aria-pressed="true"` = a checked box. `aria-disabled="true"` is disabled wherever `:disabled` is.
- **Interaction tokens**: `--color-tint-hover` and `--color-tint-pressed` are the hover and pressed steps as translucent tints, for controls with no fill of their own (over the page they equal `base-hover` and `base-pressed`). `--focus-ring-width` and `--focus-ring-offset` (2px each) size the focus ring, and `--disabled-opacity` (0.5) dims every disabled control. Like the size scale, they are on `:root, :host`, so components in a shadow root get them too.
- **`aria-invalid="true"` shows the error state**: on `input` (and on the input inside a wrapper `input`, which then shows it on the wrapper), the file input, `select`, `textarea`, `checkbox`, `radio` and `toggle`, it renders exactly as `input-error`, `select-error` and the rest, so a form can mark a field invalid for screen readers and sighted users with one attribute.
- **A heading type scale**: `heading-1` to `heading-6` set a heading by level (36, 30, 24, 20, 18 and 16px), next to `heading-xs` to `heading-9xl` by size, where `5xl` and up are the display sizes. Every heading is weight 600, and its line height and letter spacing tighten as it grows, from 1.5 and no tracking at 12px to 1 and -0.025em at 72px and up. All of it is tokens a theme can override on `:root`: `--heading-weight`, `--heading-{xs…9xl}-leading` and `-tracking`, and `--heading-{1…6}-size`, `-leading` and `-tracking`. The docs described `heading-{number}` as a pixel size, which was never in the CSS; the numbers are levels now.
- **Body text tokens and two small text roles**: `para` reads `--body-size` and `--body-leading` (16px, 1.6). `para-helper` is 13px helper text under a field in `on-base-muted`, and `para-caption` is 12px for captions, footnotes and timestamps in `on-base-subtle`, each with `--helper-size`/`-leading` and `--caption-size`/`-leading` to override, and both at least 4.5:1 on every surface.

- **App shell**: `app-shell` lays a page out as a CSS grid of an optional `app-shell-banner`, a sticky `app-shell-header`, an `app-shell-sidebar`, the `app-shell-main` column, an optional `app-shell-aside` for a table of contents and an `app-shell-footer`, for docs sites and dashboards alike. Below 64rem it is one column. From 64rem the sidebar is a column beside the content that sticks under the header and scrolls on its own, and from 80rem the aside joins it at the inline end, sticky as well. Below 64rem a sidebar with the `popover` attribute is an off-canvas drawer opened by an `app-shell-toggle` button with `popovertarget`, with no script: Escape, a click outside or a close button inside it closes it, focus goes back to the toggle, and in Chrome and Edge the rest of the page is inert while it is open. Firefox and Safari lack `interactivity: inert`, so there focus can reach the page behind the backdrop; the app shell page has an optional script of a few lines that sets `inert` around the open drawer, tested in all three engines. From 64rem the same element is an ordinary docked column, never opened as a popover, and the toggles are hidden. `app-shell-sidebar-full` runs the sidebar the full height of the window beside the header, for dashboards. A heading in the main column stops below the sticky header when a link to it is followed. Everything is in logical properties, so the layout and the drawer mirror under `dir="rtl"`. The sizes are tokens on `:root, :host`: `--app-shell-header` (4rem), `--app-shell-sidebar` (18rem), `--app-shell-aside` (16rem) and `--app-shell-gutter` (1.5rem, narrower on small screens).
- **Sidebar navigation**: `sidebar` has parts for a docs or app navigation now. `sidebar-header`, `sidebar-nav` (the part that scrolls) and `sidebar-footer` stack the panel. `sidebar-section` and `sidebar-title` make a labelled group of links, and `sidebar-group` a collapsible one on `<details>` with a chevron. `sidebar-list` holds `sidebar-item` rows, 36px tall, where a leading svg is a 16px icon and a trailing `badge`, `kbd` or `sidebar-item-end` goes to the end of the row. `sidebar-sub` is a nested list with an indentation guide. The current page is `aria-current` (any value but `"false"`) or `sidebar-active`: a `base-selected` tint, and in a `sidebar-sub` a 2px primary rail on the guide. A `<summary>` with `sidebar-item` opens nested items, and reads in the stronger text color when its group holds the current page. Groups animate their height where the browser supports it and open at once under reduced motion.
- **Table of contents**: `toc`, on a `<nav>`, with `toc-title`, `toc-list` and `toc-link`; a nested list indents its links by `--toc-indent`. The current section is `aria-current` or `toc-active`, and `toc-rail` draws a 1px guide with a 2px primary segment beside the current link. `toc-spy` adds a scroll-spy without JavaScript in browsers with CSS scroll-target groups (Chrome and Edge): the link of the section in view lights up as the page scrolls. In other browsers the `aria-current` link stays lit, and screen readers always hear `aria-current`.
- **Banner**: an announcement bar, site-wide in `app-shell-banner` or a raised card in content with `banner-inset`, with `banner-content`, `banner-actions`, eight soft colors from `banner-primary` to `banner-error`, `banner-dismiss` and `banner-state`. Dismissing needs no script: `banner-dismiss` is a real button, so Enter and Space both work and screen readers hear a button named Dismiss, and it submits an empty `<form method="dialog">` inside `banner-state`, a `<dialog open>` that is never shown. Closing that dialog hides the banner. That lasts until the page is loaded again; to keep a banner dismissed, put the button in a form your server handles and stop rendering the banner.
- **Empty state**: `empty-state`, with `empty-state-icon`, `empty-state-title`, `empty-state-description` and `empty-state-actions`, for a list, table or panel with nothing in it yet. `empty-state-dashed` outlines it.
- **WCAG 2.2 AA, verified per component**: a sweep renders every documented example in Chromium, Firefox and WebKit, in the four built-in themes, left to right and right to left, and checks text and non-text contrast (1.4.3, 1.4.11), focus visible and focus not obscured (2.4.7, 2.4.11) and target size (2.5.8). It runs as `npm run test:full`, with the app-shell suite in the same three engines, in a new CI workflow on every pull request and before every release; `npm test` stays fast, with browser checks in Chromium only and without the sweep. All 57 component pages pass and now say "Meets WCAG 2.2 AA … verified by automated tests". One exemption is written into the sweep: `skeleton-text`, a loading shimmer drawn faint on purpose, is decoration, and its example hides it with `aria-hidden="true"`; the sweep accepts low-contrast text only inside `aria-hidden`, and only for a component whose exemption is recorded with its reason. The old "full WCAG 2.2 AA conformance coming in v4" line is gone from every page, and the examples that dimmed text with `opacity-50` to `opacity-70` or `text-on-base/40` use `text-muted` instead.

### Changed

- **Breaking: controls are smaller by default, and every control of a size is the same height**: the default is 36px on 14px text (`btn` was 44px on 16px, `input` and `select` 46px). `btn`, `input`, the file input, `select`, a `rows="1"` `textarea`, `tabs` and `join` items now share one height at each size, xs to 2xl, where before a `btn-sm` and an `input-sm` were 35.6 and 39px. A size sets a height and never block padding; icons in `btn` and in an `input` used as a wrapper are sized from the text. To get closer to the 2.x look, add `density-comfortable` to `<html>` (md becomes 40px on 15px text). To get the 2.x button sizes back exactly, override the scale: `:root { --size-field-xs: 1.75rem; --text-field-xs: 0.75rem; --size-field-sm: 2.25rem; --text-field-sm: 0.875rem; --size-field-md: 2.75rem; --text-field-md: 1rem; --size-field-lg: 3.1875rem; --text-field-lg: 1.125rem; --size-field-xl: 3.625rem; --text-field-xl: 1.25rem; --size-field-2xl: 4.0625rem; --text-field-2xl: 1.375rem; }`. Inputs and selects then match those buttons rather than being 2px taller.
- **Sizes now set only the scale step**: `btn-sm`, `input-sm` and the rest set the private `--_{component}-height` and `--_{component}-font-size` and nothing else. The old hooks they wrote, such as `--btn--padding-block`, `--btn--font-size`, `--input--inline`, `--input--block`, `--input--square-size`, `--select--block`, `--textarea--block` and `--tab--padding-block`, are gone. `--btn--padding-inline` still works under its 4.0 name, `--btn-padding-inline`. `btn-square` and `btn-circle` are exactly as wide as the control is tall, as is `input-square`. A `textarea` is three lines tall by default, and one line with `rows="1"`. A `select` with `multiple` or a `size` above 1 keeps its natural height. `tabs-box` is the control height, so its padding went from 4px to 3px.
- **A new default palette for `snowberry` and `darkberry`**: one indigo brand hue in both themes, grays tinted toward it, a teal secondary instead of hot magenta, and a pink accent that no longer looks like the primary. Success, info and error are deep enough to carry white text as filled buttons in the light theme, and warning carries dark text. `darkberry` is a near-black neutral (`oklch(0.185 0.007 264)`) instead of `#050404`, with surfaces that step: sunken, canvas, base, raised. Its fills are lighter and carry dark text, so a button stays readable when hover lightens it. Every role's text passes 4.5:1 on its fill, its hover fill and its soft fill in all four theme names. To keep the 2.x colors while you move over, turn on the deprecated `frutjam-classic` theme (below).
- **`on-base-subtle` is a step lighter in dark themes**: it needed a larger share of `on-base` to stay at 4.5:1 on `base-soft` over the new dark base.
- **`base-500` is a mid gray now, not white**: the base scale ran 50, 100, 200, 300, 400, then jumped back to the page color at 500 before going dark again. `bg-base` still paints the page color. If you used `bg-base-500` to mean "the background", use `bg-base`.
- **A bare `border` draws the line color**: with the reset on, `border`, `border-t` and the rest come out in `--color-line` rather than the text color, so a divider no longer needs a color class.
- **Form controls have visible edges**: `input`, `textarea`, `select`, `checkbox`, `radio`, `toggle` and `range` drew their boundary at 1.2 to 1.9:1 against the page. They use `line-strong` now, at least 3:1 in every built-in theme (WCAG 1.4.11). The colorless `range` thumb is the text color, and its track is `line-strong`.
- **Decorative edges share one color**: card, surface, stat, tabs, table, accordion, divider, header, modal, popover, combobox, kbd, timeline and the outline/dashed styles of `btn`, `badge`, `tag` and `alert` draw `line` instead of a surface fill. Colored variants keep their color through a new `--color-{component}-line` hook.
- **Components sit on the elevation scale**: `card`, the active tab of `tabs-box`, `header-shadow` and `header-solid` are raised; `popover-content`, tooltips, `combobox-list`, the `select` picker and `menu-horizontal` submenus are floating; `modal-content`, `drawer-content` and toasts are overlay. Popovers, tooltips, drawers and toasts had no shadow before, and the rest each had a recipe of their own. A card now has a shadow by default: add `shadow-none` to take it off. `card-dashed` stays flat. Cards and floating and overlay surfaces are drawn in `base-raised`, which is the page color in light themes and a step lighter in dark ones.
- **Secondary text uses the text tiers**: `stat-title`, `stat-description`, `menu-title`, `breadcrumb-link`, `timeline-start` and step labels read `on-base-muted`, placeholders read `on-base-subtle`, and `text-warning` moved one step darker so it passes on every surface.
- **Buttons tint on hover instead of flipping to a solid fill**: `btn-ghost`, `btn-outline` and `btn-dashed` lay a translucent tint of their color over whatever they sit on, stronger when pressed, and keep their border. `btn-soft` darkens its own pale fill and keeps its text color. A solid button moves half a step toward its `-active` color on hover and the full step when pressed or selected, so pressed now looks different from hover. `btn-plain` and `btn-link` paint no fill in any state. Hover applies only on a pointer that can hover (`@media (hover: hover)`), so it no longer sticks after a tap, and never on a disabled button. If you restyled buttons in your own CSS: the styles now set the private `--_btn-background`, `--_btn-foreground`, `--_btn-background-hover` and `--_btn-background-pressed` instead of `background-color` and `color`, each color sets `--_btn-tint`, `btn-active` no longer changes `--color-btn`, and the `--btn--opacity`, `--btn--cursor` and `--btn--pointer-events` hooks are gone.
- **One focus ring, in the brand color, on everything interactive**: `:focus-visible` draws a 2px `--color-ring` outline 2px out on `btn` (links styled as buttons too), the accordion summary, `collapsible-title` (and the label of a hidden `collapsible-toggle`), `checkbox`, `radio`, `toggle`, the `range` thumb, `swap`, `input` (on the wrapper when the input is inside one), `select`, `textarea`, `link`, `breadcrumb-link`, `tag-remove` and a card with a `card-link`. `menu-item`, `tab` and `select` picker options draw it inset, so a scrolling or clipping container cannot cut it off. A `rating` draws it round the whole rating, because each star is masked to its shape. The ring used to be black or white, or the text color, and menu items had none. A mouse click shows no ring: the rules that removed the outline on `:focus` are gone, as browsers already keep it off for a click. A `badge` or `alert` that takes focus (a link, or `tabindex`) draws the same ring; in 2.x undocumented hooks set its outline to nothing.
- **`menu-active` is a subtle tint, not a gray block**: a selected menu item is drawn in `base-selected`, a light wash of the primary color, and menu items hover with a translucent tint. A focused item no longer fills; it shows the ring.
- **Disabled looks the same on every control**: 50% opacity (`--disabled-opacity`) and a not-allowed cursor, with no hover or pressed fill. It was 20% on `checkbox` and `menu-disabled`, 30% on `radio`, 40% on `tab-disabled` and 60% on `input`, `select` and `textarea`. A natively disabled control keeps pointer events, so the cursor shows; `aria-disabled="true"` and the `*-disabled` classes stop them, because they may be on a link.
- **Transitions are color and shadow only, and off under `prefers-reduced-motion: reduce`**: `btn` no longer transitions opacity, and `checkbox` no longer transitions every property, the focus ring included. Every component's transitions and animated parts (checkbox tick, toggle thumb, accordion and collapsible arrows, collapsible height, swap, drawer, modal, popover, tooltip and the rest) stop under reduced motion. The underlines `btn-link`, `link-hover` and `breadcrumb-link` draw in are kept as decoration.
- **The error state draws its edge and focus ring in the error color**: `input-error`, `select-error`, `textarea-error`, `checkbox-error`, `radio-error` and `toggle-error` (and `aria-invalid="true"`) draw the border, the checkbox's edge, the radio's ring and dot, and the toggle's track in `--color-error` in every state, at least 3:1 on every surface in every built-in theme, and their focus ring is the error color instead of the brand color. The border no longer lightens to `error-400` on focus, and an unchecked `toggle-error` now shows its track in the error color.
- **Breaking: headings are semibold, with tracking and a line height per size**: `heading` and its sizes were bold (700) at a line height of 1.15 at every size, so small headings were cramped and large ones loose. They are 600 now, with negative letter spacing scaled to the size and a line height that tightens as the size grows (see Added). To get the old weight back, set `:root { --heading-weight: 700; }`. Headings in Arabic script (`lang` `ar`, `fa`, `ur`, `ps`, `ckb`, `sd` or `ug`) or in right-to-left text keep normal letter spacing at every size, because tracking breaks the joins between Arabic letters.
- **`link` hover thickens the underline**: it faded the text to 65% opacity, which took it below 4.5:1.
- **Inactive tabs are 4.5:1 text**: their label went from 60% to 72% of the text color, and the active label uses `primary-text` rather than `primary`.
- **`neutral-active` steps toward the page color**: neutral is near black in a light theme and near white in a dark one, where shading it toward black or white barely moved it, so a solid `btn-neutral` showed no hover in `darkberry`.
- **Breaking: `sidebar` is a navigation panel and no longer sizes or positions itself**: in 2.x it set `position: sticky`, a `max-height` of the window minus 57px, a border on both inline sides in `base-soft` and a 1.25rem gap between its children. In 4.0 it is a column on the base surface with a `line` border on its inline-end side only, and its new parts space themselves; the app shell places it. A 2.x sidebar still renders as a panel with its menu, but without the start border or the gap, and one taller than the window makes the page longer instead of scrolling inside. To migrate:
  1. In a layout of your own, add back what you relied on, for example `border-s border-line` for the start border, `gap-5` for the gap and `sticky top-0 h-dvh` (with your header's height as the offset) for a sidebar that stays in place and scrolls inside.
  2. For a page layout, replace the hand-made grid and its offsets with `app-shell`, `app-shell-header`, `app-shell-sidebar` beside `sidebar`, `app-shell-main` and `app-shell-aside`, and set the widths with the `--app-shell-*` tokens.
  3. For a mobile drawer, replace the `<dialog class="drawer drawer-start">` around the sidebar and its `onclick` handlers with the `popover` attribute and an `id` on the sidebar, and a button with `popovertarget`.
  4. Optionally, for the rail and the 36px rows, move `menu`, `menu-item` and `menu-title` inside the sidebar to `sidebar-list`, `sidebar-item` and `sidebar-title`, and nested lists to `sidebar-sub`; keep `aria-current="page"` and drop `menu-active`. A menu inside a sidebar keeps working.
  5. Check the page with `dir="rtl"`: the border, the drawer and the rail are on the inline sides now.
- **Breaking: one shape vocabulary**: `-square`, `-circle`, `-pill` and `-rounded` mean the same on every component that has them. `-square` makes a component with a natural width (`btn`, `badge`, `input`) 1:1 at every size with its default corners, and gives a component that is 1:1 already (`avatar`, `checkbox`, `radio`) the smallest corners, the theme's `--border-radius`. `-circle` is 1:1 and fully round, `-pill` is fully round ends at the natural width, and `-rounded` is softer corners that never become round: 1.5 times the component's default radius, at most 40% of its single-line height, never less than the default. So `btn-rounded`, which set the default radius and did nothing, is 12px (11.2px at xs); `alert-rounded` and `badge-rounded`, which were the pill, follow the same rule (12px from md, and `badge-xs` keeps its 8px default); the radio is a circle by default (it was 6px) and `radio-square` is 4px (it was 8px, rounder than the default); and `checkbox-square` is 4px (it was 6px, the default). The [shapes page](https://frutjam.com/docs/shapes) has the table of which component offers which shape.
- **Breaking: ratings keep every star a 24px target (WCAG 2.5.8)**: with `rating-xs` to `rating-xl` working (2.5.2), `rating-xs` and `rating-sm` drew 16 and 20px stars 2px apart, and a half rating's halves were 12px wide. In a rating made of radio inputs, stars under 24px are now spaced 24px centre to centre (an 8px gap at xs, 4px at sm), and a half rating draws its stars at least 48px, so each half is 24px wide. A display rating (`div` items, `role="img"` on the rating) is no target: it keeps its size and spacing at every size, half stars included, and takes no pointer cursor or hover fill. The docs' display examples used `role="radio"` on items nobody could operate; they use `role="img"` and an `aria-label` on the rating now. In 2.x a half rating drew each half in a full-size box, which hid the problem and cut the shape off.
- **Breaking in right-to-left layouts: `modal-slide-start` and `modal-slide-end` mirror**: start moves the modal toward the inline start, in from the right in left-to-right layouts as before and in from the left in right-to-left ones; end is the reverse. In 2.x the directions were physical. If a right-to-left page relied on the old direction, swap the two classes there.

### Deprecated

- **`frutjam-classic`, the 2.x palette, opt-in and removed in 5.0**: add `classicTheme: true` to the plugin options (`@plugin "frutjam" { classicTheme: true; }`, or the same key passed to `frutjam/postcss`), then set `data-theme="frutjam-classic"` or `"frutjam-classic-dark"`. Without a build step, link `dist/themes/frutjam-classic.css` after Frutjam. It is in no default bundle, it does not meet WCAG AA, and it restores colors only: the semantic tokens, control borders and the other 4.0 changes still apply. Enabling it logs a deprecation warning.

### Fixed

- **`combobox-{role}` did not color the highlighted item**: `combobox-item` declared the highlight color on itself, so a color on the wrapper never reached it, and the documented `combobox-error` example drew primary. The item now reads `--color-combobox-active` and `--color-on-combobox-active` from the combobox. Its text is the role's `on-{role}-soft`, at least 4.6:1 in every built-in theme, where the old `{role}-800` text would have been 4.17:1 (secondary) and 4.29:1 (error) in dark.
- **The combobox helpers used classes the CSS does not have**: `createCombobox` looked for `.combobox-dropdown` (the list is `combobox-list`), and `useCombobox` emitted `combobox-option` and `combobox-option-active` (they are `combobox-item` and `combobox-active`). `createCombobox` also marks the highlighted option `aria-selected="true"` now.
- **`checkbox-error` was barely visible in dark themes**: its edge was `error-600`, and `error-700` when focused, at 2.4 and 1.6:1 against a dark `base-soft`.
- **`btn-block` put an icon on a line of its own**: it set `display: block`, so a button with an icon and a label stacked them (60px tall). It is `display: flex` now.
- **`prose-frutjam` lead paragraphs and captions were white in the light theme**: they read `on-neutral`. They use the muted and subtle text colors now.
- **`base-selected` was pink in `snowberry`**: it mixed the indigo primary into a white base written `oklch(1 0 0)`, and an oklch mix swings the hue toward the white's hue of 0. It mixes in oklab now, which has no hue to swing.
- **Through the Tailwind plugin, a rule could lose a nested block**: the plugin stores rules as objects, and of two identical nested blocks in one rule only the last survived. `join` lost the rule that rounds its items' outer corners, because `@apply join-horizontal` adds a second `& .join-item` block. Duplicates are merged now, keeping their order.
- **Through the Tailwind plugin, the collapsible arrow ignored reduced motion**: the rule that stops its transition went out as a base rule, below the transition it overrides. It is part of the utility now.
- **`drawer-start` and `drawer-end` slid in from the wrong side in right-to-left layouts**: the panel sat on the inline side, but its slide was physical, so in RTL a start drawer on the right flew in from the left across the page. The slide follows the writing direction now; `drawer-top` and `drawer-bottom` are unchanged.
- **`-warning` edges, toggle thumbs and stat values fell below WCAG contrast**: the warning yellow is 1.7:1 on a light page and its hover step 2.7:1, so the `-warning` edge of `input`, `select`, `textarea` and `radio`, the `toggle-warning` track and the `stat-warning` value failed 1.4.11 or 1.4.3, and the white toggle thumb was 2.7–4.0:1 on a checked track in the dark themes. New tokens `--color-{role}-line` (`primary-line` … `error-line`) give each role a color for edges and tracks that is at least 3:1 on every surface: the hover step, except warning in light themes, which takes `warning-700`. Colored field and radio edges (at rest and focused) and toggle tracks use them; the toggle thumb is the page color, so it clears 3:1 on every track; `stat-{role}` values use the `-text` colors. `contrast.test.mjs` measures every `-line` token on every surface.
- **`-soft` and `-ghost` fields did not show where the field was**: `input-soft`, `select-soft` and `textarea-soft` had only a fill at 1.2–1.4:1 against the page, and the `-ghost` styles nothing at all until focused (WCAG 1.4.11). They keep their fill or their open look and draw an underline in the field's edge color, `line-strong` or the role's `-line`, at least 3:1. `textarea-soft` had no fill on a plain textarea either: it read a variable only the color classes set.
- **Colored ranges could not be seen, and WebKit cut the thumb's focus ring**: `range-primary` to `range-error` drew the track in the role's soft tint, about 1.3:1 on the page, and `range-warning`'s thumb was 1.7:1 on it (WCAG 1.4.11). The track is the role's `-line` now, and the thumb the page color with a 2px rim in the same `-line`, so the track is at least 3:1 on the page and the thumb on the track. A range is 8px taller, room for the 2px ring 2px out: WebKit clipped the ring to the range's own box, top and bottom.
- **Five focus indicators were missing or could not be seen**: a focused `combobox-item` drew only the browser default; a focusable `diff` and its `diff-resizer` showed nothing; a `collapsible-peek`, whose only trigger is the overlay, showed nothing on its hidden toggle, and WebKit did not scroll that 0×0 toggle into view; a `swap` that is also a `badge` lost its ring to the badge's outline; and the `tag-remove` ring was about 1.2:1 on a colored tag (WCAG 2.4.7, 1.4.11, 2.4.11). Each now draws the 2px `--color-ring` outline: inside the item for `combobox-item`, around the figure for `diff` and inside the handle's pill for its resizer, around the whole collapsible when it has no `collapsible-title`, and in the tag's text color on colored tags. `collapsible-toggle` now covers the collapsible, with no pointer events, so every browser has a box to scroll to. `tag-remove` has no tint at rest, which put its × at 3.5–4.5:1 on colored tags; it is the tag's own text on the tag, and hover draws a 1px ring instead of a deeper tint.
- **`chat-header` and `chat-footer` were about 3.4:1 in the light themes**: they faded the text with `opacity: 0.5` (WCAG 1.4.3). They use `on-base-muted` now.
- **The `hero` overlay example was about 3.5:1**: it put `text-on-neutral` on the default half-strength gray `hero-overlay` over a light surface, and its `bg-opacity-60` is not a Tailwind 4 class (WCAG 1.4.3). The example now puts the overlay over a background image, in `bg-neutral/70`: at least 6.5:1 for `text-on-neutral` over any image in every built-in theme.
- **The `skeleton-text` example read as content**: its faint shimmer text, about 1.5:1 by design, was exposed to assistive technology as if it were the answer itself. The example marks it `aria-hidden="true"` and announces the status in a `role="status"` paragraph with screen-reader text, and the page says to do the same.

## [2.5.2] - 2026-12-14

### Fixed

- **`rating-xs`, `rating-sm`, `rating-lg` and `rating-xl` did nothing**: every star declared its own default size (`--rate--size: 1.5rem`), which hid the size a class sets on the `.rating`, so every rating drew 24px stars whatever its size class. The stars now take the size from the `.rating`, half stars included, and fall back to 1.5rem without a size class, as before. A test now checks the built stylesheet for it.

## [2.5.1] - 2026-12-14

### Fixed

- **The breadcrumb separator pointed down in right-to-left layouts**: since 1.10.0 its borders follow the writing direction, but the rotation for RTL was still the one written for physical borders, so on a `dir="rtl"` page the chevron between items pointed down. It points left now, toward the next item. Left-to-right pages are unchanged. A test now works out where the separator points from the built CSS, in both directions.

## [2.5.0] - 2026-12-13

A fix release. It is a minor version rather than a patch because some of the fixes change how correct markup looks: check the placeholders, any `dark:` utilities if you use `@plugin "frutjam"`, and `hover:text-*` / `dark:text-*` colors after upgrading.

### Fixed

- **Placeholders looked like typed text**: a rule meant for disabled inputs ran on every `input`, so the placeholder was painted in the full text color. It is gone, and input and textarea placeholders are 65% of the text color now, at least 4.5:1 in both themes (the 30% the stray rule was hiding was 1.9:1). Disabled inputs look as before.
- **`@plugin "frutjam"` and `frutjam/postcss` now emit the same CSS**: on 2.4.3 the two builds differed in 500-odd rules. In the Tailwind plugin, `dark:` followed the system setting instead of `data-theme`, and Frutjam's other custom variants (`hover-enabled:`, `checked-or-aria-checked:` and the rest) did not exist. Frutjam's base rules sat in a sub-layer and lost to Tailwind's preflight. `@property` rules were dropped, so `countdown` did not animate. Autoprefixer ran at build time and left `::-moz-placeholder` rules and an invalid `oobject-fit`. With `prefix`, Tailwind's own `table` and `mask-circle` were baked into Frutjam's classes. A test now compiles the whole library both ways with six option sets and compares the results rule by rule.
- **`hover:text-primary`, `dark:text-primary` and `text-primary/70` used the fill color**: under a variant or an opacity, the `text-{color}` utilities fell back to the 500 fill shade instead of the readable 700 (light) / 300 (dark) shade that `text-primary` uses. Same for every color role.
- **Inline `code` and `hr` beat your utilities**: their reboot rules were unlayered, so `text-*` or `border-*` on a `<code>` or `<hr>` had no effect. They are in `@layer base` now, which also lets code inside `alert` and `chat` take the component's color.
- **Inline `code` was unreadable in solid alerts and chat bubbles**: it took the component's text color but kept the light-grey code background, so a white `<code>` sat on a light-grey chip (1.2:1) in `alert-error`, `chat-bubble-primary` and every other solid color. This already happened with `@plugin "frutjam"`; layering the reboot rule would have brought it to the CDN and PostCSS builds too. Inside `alert` and `chat-bubble` the chip is now an outline in the text color with no fill, so code reads exactly like the label around it. The contrast test now measures inline code in every alert style and chat bubble color, in all four themes, and no longer misreads semi-transparent colors.
- **Vitest failed on Windows depending on the shell**: started from a lowercase drive letter (as VS Code's terminal does), it loaded itself twice and found no tests. `npm test` now runs the Vitest suite too, and the release workflow installs its dependencies.
- **Docs: Overriding a component**: the Configuration page shows the way that works in both builds, a plain rule in `@layer utilities` after `@plugin "frutjam"`. A second `@utility btn-sm` of your own is ordered by the properties it sets, not by where you wrote it, so it could lose to Frutjam's. A test holds the documented pattern in both builds.
- **Docs: Theme overrides go in `@layer base`**: the docs put custom themes in `@layer theme`, where changing Snowberry or Darkberry silently lost in both builds. The Themes page now shows how to adjust a built-in theme. The Configuration page no longer promises that Frutjam calculates missing `--color-on-*` text colors, which it never did.
- **Docs: Classes that do not exist**: the docs used `heading-base`, `para-base`, `heading-{number}`, `para-{number}`, `tag-pill` and friends, `select-outline`, `modal-slide-top`/`-bottom` and others. They now use real classes, and a test fails the build when a docs page uses a Frutjam class the build does not define. `modal-slide-start` and `-end` are documented as they behave: from the right and from the left, not mirrored in RTL.
- **Docs: Accurate claims**: "WCAG AA guaranteed" is gone. The built-in themes' text color pairs meet WCAG AA contrast, but some control borders and focus states do not reach the 3:1 non-text contrast, and the README lists those gaps. Component pages say "WCAG AA" only for tag, badge, button and alert, whose label contrast a test measures in every theme; the others say "Built with accessibility in mind — full WCAG 2.2 AA conformance coming in v3", in every language. Modal, drawer, header and sidebar no longer say "no JavaScript required": they open with one native dialog call. The README's modal example, which used `popovertarget` and never appeared, uses `showModal()`.

## [2.4.3] - 2026-11-26

### Fixed

- **Some modifiers ignored your Tailwind prefix, and shipped even when unused**: `table-hover`, the zebras and pins, the table sizes, `swap-rotate` and `drawer-content` went out as base rules rather than utilities, so a `prefix(fj)` never reached them and they were included whether you used them or not. They are ordinary utilities now: 1,981 bytes off a project that uses one component, and identical output for everyone else.
- **`countdown` shipped 5.9 kB to every project**: the rule carrying the digits 000 to 999 sat outside the utility, so it went out even when nothing used a countdown, in a rule that could never match anyway. It is nested inside the utility now.
- **`tag-soft` and `tag-outline` were unreadable without a color**: both drew the label in a surface color, so a plain `tag tag-soft` came out grey on grey and the outline one was nearly invisible, worst on the dark themes. They have their own `--color-tag-soft` pair and `--tag-variant-text` now, the way `badge` always had.

## [2.4.2] - 2026-11-18

### Changed

- **`alert` now paints its buttons**: A plain `btn` inside an alert takes the alert's colors rather than the page's, so an action in a warning alert comes out amber instead of grey. A button that names a color of its own, like `btn-primary`, is left alone.

## [2.4.1] - 2026-11-15

### Fixed

- **`table` ignored column alignment**: Markdown's `:---:` and `---:` say a column should be centered or right-aligned, and `.table` pushed everything left anyway. A cell that asks for an alignment now keeps it.

## [2.4.0] - 2026-11-05

### Added

- **`toast-slide-up`, `-down`, `-start`, `-end`**: Set which direction a toast slides in from. They all fade and rise in by default, and don't animate at all if you've got reduced motion turned on.
- **`--toast--width`**: Caps a toast at `24rem` so a long message doesn't stretch across a phone. Bump it if that's too narrow.

### Fixed

- **`progress`, `drawer`, `footer`, `hero` and `sidebar` came out the wrong size without Tailwind**: They size themselves off `--spacing`, and the standalone stylesheets from 2.3.0 don't set it, so a progress bar ended up with no height at all. Thanks to @tridev-tej for catching it.
- **Font sizes collapsed without Tailwind**: `para`, `para-xs` through `para-9xl`, `accordion` and `table` read `--text-*` from Tailwind's theme, which the standalone stylesheets don't have, so the text came out at whatever size it inherited. Same cause as the sizing bug above.
- **A disabled `input` had the wrong border color**: it read `--input`, which doesn't exist. Should have been `--color-input`, which the component defines two lines up.
- **Bold text was the wrong color inside `alert` and `chat`**: Only `p` and `li` picked up the component's color, so a `<strong>` could come out white on a pale `alert-info`. Headings and inline code the same.
- **`toast-center` and `toast-middle` cancelled each other out**: You could have one or the other but never both, so a toast in the middle of the screen wasn't possible. Uses alignment now rather than transforms. The container stretches across the viewport as part of that; clicks still pass through it, but worth a look if you've styled `.toast` yourself.
- **`prose-frutjam` was printing backticks around inline code**: Typography adds them by default and it had never been turned off.

## [2.3.0] - 2026-10-06

### Added

- **Use Frutjam without Tailwind**: `import 'frutjam/css'` gives every component as plain CSS, for UnoCSS, Vite, Astro, Rails or a page with no build step at all. 30 KB gzipped, against 40 KB for the bundle that carries Tailwind's utilities too. Single pieces import as `frutjam/css/components/button`, `frutjam/css/base` and `frutjam/css/themes/darkberry`.
- **UnoCSS preset**: `import { presetFrutjam } from 'frutjam/unocss'`. Every class the Tailwind plugin generates, tree-shaken the same way, with variants: `md:btn-error`, `hover:card-primary`. Add `presetAttributify()` and the component name becomes an attribute, `btn="error xl"`. Options are `preflight`, `prefix` and `layer`. Generated from the same objects the Tailwind plugin ships, so the two cannot describe different components, and `@unocss/core` is an optional peer dependency, so nothing changes for Tailwind users. One exception: UnoCSS reserves `link` for the `:link` pseudo-class and splits on `-`, so `link-2xl` generates nothing unless you set `separators: [':']` or give the preset a `prefix`. It is the only component whose name collides, and only under UnoCSS. The [installation guide](https://frutjam.com/docs/installation) has the detail.
- **`card-link`**: Makes the whole card the click target for one link, and moves the focus ring to the card so what is highlighted matches what is clickable. Opt-in, existing cards are unchanged.

### Fixed

- **Colour tokens were empty in `dist/base.css`**: `@theme inline` compiled to self-referential and circular custom properties, so every colour resolved to nothing and components rendered transparent. Only reachable by importing the compiled CSS directly, which was not possible before this release.

## [2.2.6] - 2026-09-17

### Fixed

- **`header-fixed` not working**: Position modifiers are now applied via `--header-position` custom property so declaration order no longer matters.
- **`header-blur` creating unwanted stacking context**: Default changed from `blur(0px)` to `none` — no filter is applied unless `header-blur` is explicitly used. Fixes drawers getting trapped inside the header's bounding box.
- **Drawer rendering under fixed header**: Drawer `z-index` raised from `999` to `1000` so it always appears above the header.

## [2.2.5] - 2026-07-20

### Fixed

- **Tailwind 4.3.3 compatibility**: Active and expanded states stopped applying in `collapsible`, `combobox-item`, `drawer`, `swap`, `swap-rotate`, `swap-flip`, and `tooltip` after upgrading to Tailwind 4.3.3 ([tailwindlabs/tailwindcss#20124](https://github.com/tailwindlabs/tailwindcss/pull/20124)). Fixed by converting compound selectors inside `@utility` blocks to `:is()` syntax.
- **`createCombobox` keyboard navigation invisible**: Arrow-key highlight was not visible — `highlight()` was toggling `combobox-option-active` which has no CSS. Changed to `combobox-item-active`.
- **`createCombobox` item targeting**: JS queried `.combobox-option` while the CSS utility uses `.combobox-item`, requiring two classes per item. The helper now uses `.combobox-item` directly.
- **Inline code wrapping**: Removed `white-space: nowrap` from inline `code` elements — it prevented wrapping but caused horizontal overflow in narrow containers and prose.

## [2.2.4] - 2026-07-18

### Fixed

- **Inline code and hr styles overridden by Tailwind preflight**: Inline code padding and hr border were being overridden by Tailwind's universal preflight reset when placed outside a cascade layer. Both are now declared outside any layer so they always take effect regardless of how Tailwind is configured.
- **Inline code word wrapping**: Inline code elements no longer break mid-word inside table cells or narrow containers.
- **Inline code font weight**: Removed hardcoded bold weight from inline code to allow natural inheritance from the surrounding context.

## [2.2.3] - 2026-07-02

### Fixed

- **`navbar` horizontal placement li selector**: Fixed an invalid CSS selector in `navbar-start`, `navbar-center`, and `navbar-end` that caused `white-space: nowrap` to never apply to list items. The previous selector required a list item to be a direct child of two different elements simultaneously, which is impossible. The corrected selector properly targets list items inside the navbar list.

## [2.2.2] - 2026-07-01

### Fixed

- **`navbar` list item text wrapping in horizontal layouts**: Nav items no longer wrap text vertically in `navbar-start`, `navbar-center`, and `navbar-end` placements. Adds `white-space: nowrap` to `li` elements in horizontal navbar variants, consistent with the same rule on `btn`, `tab`, `menu`, and `breadcrumb-list`.

## [2.2.1] - 2026-06-07

### Fixed

- **`stats-horizontal` and `stats-vertical` divider lines**: Divider override rules are now placed inside the `stats-horizontal` / `stats-vertical` utilities as forward-nested `& .stat + .stat` rules. The previous approach used ancestor/backward nesting (`.stats-vertical & + &` inside `@utility stat`) which Tailwind v4's `addUtilities()` silently drops, causing dividers to render incorrectly when either modifier was applied via the plugin.

## [2.2.0] - 2026-06-06

### Added

- **`stats-horizontal` modifier**: New explicit horizontal layout variant for `stats`. Mirrors the default behavior as a named class, making it straightforward to switch between orientations with responsive variants (e.g. `stats-vertical md:stats-horizontal`).

### Fixed

- **`stats-vertical` divider lines**: Dividers between stat items now render as horizontal lines when `stats-vertical` is applied. Previously, `border-inline-start` was used regardless of orientation, causing incorrect vertical lines.
- **`divider` label text wrapping**: Label text (e.g. "OR") no longer wraps when the divider is placed in a narrow container.
- **`btn` text wrapping**: Button text no longer wraps when placed in a narrow container.

## [2.1.2] - 2026-05-14

### Fixed

- **UA font inheritance on interactive components**: `btn`, `input`, `textarea`, and `select` now include `font: inherit` so they inherit the page font-family rather than silently falling back to the system UI font. The explicit `font-size` each utility already declares continues to take effect as before.
- **`menu-item` UA resets for `<button>` usage**: `menu-item` now resets `background`, `border`, `font`, and `width` so it renders correctly when applied to a `<button>` element.
- **`collapsible-title` UA resets for `<button>` usage**: `collapsible-title` now resets `background`, `border`, and `font` so it renders correctly when applied to a `<button>` element.

## [2.1.1] - 2026-05-13

### Fixed

- **Color contrast on `text-base`**: `text-base` had failing color contrast — it was using a raw base color instead of the body color token. Updated to use `var(--color-body)` so text meets contrast requirements in both light and dark themes.

## [2.1.0] - 2026-05-13

### Added

- **`marquee` component**: New pure-CSS infinite scrolling strip. Supports horizontal and vertical directions, pause-on-hover (`marquee-pause`), reverse playback (`marquee-reverse`), gradient fade edges (`marquee-fade`), and three speed presets (`marquee-slow`, `marquee-normal`, `marquee-fast`). Gap between items is controlled via `--marquee--gap` and is consistent at the loop seam. Respects `prefers-reduced-motion` automatically.

### Fixed

- **Color contrast on `footer-title`**: `footer-title` was using `opacity: 60%` which reduced contrast across the entire element. Replaced with `color: inherit` so the title inherits its parent's color at full opacity.

## [2.0.6] - 2026-05-13

### Added

- **CDN fields in `package.json`**: Added `unpkg` and `jsdelivr` fields pointing to `./dist/frutjam.min.css` so the minified stylesheet is served automatically by unpkg and jsDelivr CDNs.

### Fixed

- **Text-color utilities not applying**: `text-primary`, `text-success`, `text-warning`, and other semantic text-color utilities were not applying in some setups — the color appeared but without the correct light/dark contrast. Now fixed; these utilities work correctly in both light and dark mode regardless of your Tailwind configuration.

## [2.0.5] - 2026-05-13

### Fixed

- **`skeleton-text` shimmer animation**: `skeleton-text` was incorrectly hiding text and showing a blank bar instead of animating. It now shimmers over the visible text content as intended.

- **UA default resets — interactive components**: `btn`, `badge`, `tag`, and `menu-item` now reset `text-decoration: none` so they render correctly when used as `<a>` elements inside prose or content areas. `btn` adds `vertical-align: middle` for consistent inline alignment when used on `<a>`. `menu-item` and `tag` add `appearance: none` to suppress browser button chrome when used on `<button>`. `tab` adds `text-decoration: none` for the same reason as `btn`.

- **Color contrast on text utilities**: `text-primary`, `text-success`, `text-warning`, and other semantic text color utilities had failing color contrast — now fixed. Text is readable in both light and dark themes.
- **Color contrast on menu and stat labels**: `menu-title`, `stat-title`, and `stat-desc` had failing color contrast — now fixed. Labels are consistently legible regardless of the active theme.
- **Text color inside `alert` and `chat-bubble`**: Paragraphs and list items inside alerts and chat bubbles now correctly inherit the component's text color instead of being overridden by global styles.
- **Text color inside `card`**: Paragraphs inside cards now correctly inherit the card's text color instead of being overridden by global styles.
- **Global style specificity**: Base styles for `p`, lists, and `strong` elements no longer override component or utility styles, so inline color utilities always win as expected.

## [2.0.4] - 2026-05-10

### Fixed

- **UA default resets (continued)**: `checkbox`, `radio`, and `tab` (radio input) now explicitly set `border: none` so browser UA and host-page CSS framework borders are suppressed when `appearance: none` removes native rendering. `breadcrumb-list` (`<ol>`) now sets `list-style: none; padding: 0; margin: 0` so breadcrumb items render without numbered bullets or extra indent when the global reset is disabled.

## [2.0.3] - 2026-05-10

### Fixed

- **UA default resets**: Components that target elements with significant browser UA defaults (`[popover]`, `<dialog>`, `<button>`, `<input>`, `<progress>`, `<table>`) now explicitly reset `border`, `inset`, `margin`, `color`, `appearance`, and `border-collapse` where applicable, so they render correctly regardless of the host page's CSS.

## [2.0.2] - 2026-05-10

### Fixed

- **`root` option — theme selector scoping**: When a custom `root` selector is configured, `[data-theme]` selectors are now scoped to that root as compound selectors instead of remaining global. Previously, theme variable rules still targeted the page-level `:root`, causing CSS variable conflicts when the component was embedded in another page. Applies to both the PostCSS `@plugin` path and the Tailwind v4 plugin path.

## [2.0.1] - 2026-05-07

### Added

- **`CONTRIBUTING.md`**: Added contribution guidelines covering branch naming, commit conventions, CSS authoring rules (cascade specificity, CSS variables, native-first approach), and PR checklist
- **docs — JS & React helper examples**: Added `frutjam/js` and `frutjam/react` usage sections to `carousel`, `collapsible`, `combobox`, `drawer`, and `tooltip` component pages
- **docs — `configuration`**: Expanded `reset` and `root` option docs with detailed explanations, a comparison table, and a scoped wrapper example for coexisting with other CSS frameworks

### Fixed

- **Cascade specificity architecture**: All components now follow a clear three-tier priority model, so any inline utility class always overrides a component default — no `!important` needed, and no surprise specificity battles:
  1. **Inline class on the element** — highest priority, always wins
  2. **Parent component context** — mid-level, inherited naturally through CSS variables or `color: inherit`
  3. **Root baseline** — lowest priority, the component's out-of-the-box default

- **docs — `card`**: Moved `card-actions` inside `card-content` in the "Card with Actions" example
- **`accordion`**: Added `:focus-visible` outline on `<summary>` elements for keyboard navigation (WCAG 2.4.7)
- **`carousel`**: `scroll-behavior: smooth` now respects `prefers-reduced-motion`; JS `scrollIntoView` also switches to instant scroll when motion is reduced (WCAG 2.3.3)
- **`range`**: Added `:focus-visible` outline on `::-moz-range-thumb` so Firefox keyboard users see a focus indicator (WCAG 2.4.7)
- **`frutjam/js` — `createToastManager`**: Container is initialized with `aria-live="polite"` and `aria-atomic="false"`; error/warning toasts receive `role="alert"`, all others receive `role="status"` so screen readers announce notifications (WCAG 4.1.3)
- **`frutjam/js` — `createCollapsible`**: `open`, `close`, and `toggle` now sync `aria-expanded` on any `[aria-expanded]` trigger found inside the container (WCAG 4.1.2)
- **`frutjam/js` — `createTabs`**: Sets `role="tablist/tab/tabpanel"` on elements, generates stable IDs, wires `aria-controls` / `aria-labelledby` between tabs and panels, manages `tabindex`, and adds Arrow / Home / End keyboard navigation (WCAG 1.3.1, 2.1.1)
- **`frutjam/js` — `createCombobox`**: Auto-discovers or creates the listbox element, assigns `role="listbox"` and a stable ID, wires `aria-controls` and `aria-activedescendant` on the input, and assigns stable IDs to each option (WCAG 1.3.1)
- **`frutjam/react` — `useCombobox`**: Added `listboxProps` (`role="listbox"`, `id`); `inputProps` now includes `aria-controls` and `aria-activedescendant`; each `optionProps` entry includes a stable `id` (WCAG 1.3.1)
- **`frutjam/react` — `useTabs`**: Added `tablistProps`; `tabProps` now includes stable `id`, `aria-controls`, `aria-selected`, `tabIndex`, and an `onKeyDown` handler for Arrow / Home / End navigation; `panelProps` now includes stable `id`, `aria-labelledby`, and `tabIndex` (WCAG 1.3.1, 2.1.1)
- **`frutjam/react` — `useCollapsible`**: `open`, `close`, and `toggle` now sync `aria-expanded` on any `[aria-expanded]` trigger inside the container ref (WCAG 4.1.2)
- **`popover`**: `popover-content` margins now default to `0`; each placement utility sets only the axis it needs (block margins for top/bottom, inline margins for start/end), eliminating unwanted cross-axis offset
- **`typography`**: `--tw-prose-counters` now uses `var(--color-neutral)` instead of `var(--color-on-neutral)` to match list bullet color

## [2.0.0] - 2026-05-02

### Added

- **`status`**: New status dot component for presence/state indicators (online, offline, busy, etc.); supports color variants (`status-primary` → `status-error`) and size variants (`status-xs` → `status-xl`); uses `outline` ring separator for clean appearance on any background
- **`indicator`**: New indicator/overlay component for positioning badges over other elements; supports placement modifiers (`indicator-start/end/center`, `indicator-top/middle/bottom`)
- **`carousel`**: New scroll-snap carousel component with `carousel-item` children; supports `carousel-vertical`, `carousel-center`, and `carousel-end` variants
- **`combobox`**: New searchable dropdown component with `combobox-list`, `combobox-option`, and `combobox-open` classes; supports color and size variants, open state via JS or `combobox-open` class
- **`diff`**: New before/after comparison component
- **`radial-progress`**: New circular progress indicator component; set progress via `--value` (0–100); optionally override `--size` (default `5rem`) and `--thickness` (default 10% of size)
- **`swap`**: New CSS-only toggle component for switching between two elements; supports `swap-rotate` and `swap-flip` animation styles, and `swap-active` class for JS-controlled state
- **`countdown`**: New countdown component
- **`input`**: Added `input-square` modifier for square/PIN-style inputs
- **`kbd`**: New keyboard key component
- **`loading`**: New loading spinner/indicator component
- **`mask`**: New mask component with shape variants
- **`range`**: New range slider input component
- **`rating`**: New star rating component
- **`select`**: New select dropdown component
- **`skeleton`**: New skeleton loading placeholder component
- **`stat`**: New stat/statistic display component
- **`steps`**: New steps/progress tracker component with `steps-horizontal` and `steps-vertical` layout variants
- **`tabs`**: New tabs navigation component
- **`tag`**: New tag/chip component
- **`textarea`**: New textarea component
- **`timeline`**: New timeline component with `timeline-horizontal` and `timeline-vertical` layout variants, `timeline-snap-start`, and `timeline-snap-end`
- **`toast`**: New toast notification container component with placement variants (`toast-top/middle/bottom`, `toast-start/center/end`)
- **`toggle`**: New toggle switch component
- **`avatar`**: New component with size variants (`avatar-xs` → `avatar-2xl`), shape variants (`avatar-circle`, `avatar-square`, `avatar-rounded`), color variants, ring (`avatar-ring`), status indicators (`avatar-status`, `avatar-online`, `avatar-offline`, `avatar-busy`, `avatar-away`), mask shapes (`avatar-mask-squircle`, `avatar-mask-hexagon`, `avatar-mask-triangle`), and group layout (`avatar-group`)
- **`chat`**: New component with `chat-start` / `chat-end` alignment, `chat-bubble`, `chat-avatar`, `chat-footer`, size variants (`chat-xs` → `chat-xl`), and color variants (`chat-bubble-primary`, `chat-bubble-error`, etc.)
- **`hero`**: New component with `hero-content` for centered content and `hero-overlay` for background image overlays
- **`footer`**: New component with `footer-title`, direction variants (`footer-horizontal`, `footer-vertical`), and `footer-center` for centered layouts
- **`header`**: Added `header-start`, `header-center`, and `header-end` slot utilities for grid-based content placement, plus new state utilities `header-fixed`, `header-shadow`, `header-blur`, `header-transparent`, `header-solid`, and size variants `header-sm` and `header-lg`
- **`divider`**: Added `divider-dotted` style variant
- **`frutjam/js`**: Vanilla ES module helpers for interactive components — `createModal`, `createDrawer`, `createCollapsible`, `createTooltip`, `createTabs`, `createToast`, `createCarousel`, `createCombobox`
- **`frutjam/react`**: React hooks for the same set — `useModal`, `useDrawer`, `useCollapsible`, `useTooltip`, `useTabs`, `useToast`, `useCarousel`, `useCombobox`; each returns a `ref` + control methods with no extra dependencies
- **Multi-framework code examples**: All 51 component doc pages now include HTML and React tabs in the Basic Usage snippet; `modal` and JS-controlled `tabs` additionally include Vue, Svelte, and Angular tabs where the wiring differs meaningfully
- **Installation docs**: New sections for `frutjam/js` and `frutjam/react` in `content/docs/installation.html`, clearly positioned as optional helpers for non-native components

### Changed

- **`@plugin`** [BREAKING]: Load Frutjam with `@plugin "frutjam"` instead of `@import "frutjam"`:
  ```css
  @plugin "frutjam";

  /* or with options: */
  @plugin "frutjam" {
    prefix: fj;
    reset: true;
    root: :host;
    themes: snowberry, darkberry;
    include: button, card, alert;
  }
  ```
- **`accordion`** [BREAKING]: `accordion-body` renamed to `accordion-content`
- **`alert`** [BREAKING]: `alert-x` renamed to `alert-horizontal`; `alert-y` renamed to `alert-vertical`
- **`card`** [BREAKING]: `card-body` renamed to `card-content`
- **`divider`** [BREAKING]: `divider-x` renamed to `divider-horizontal`; `divider-y` renamed to `divider-vertical`
- **`drawer`** [BREAKING]: `drawer-body` renamed to `drawer-content`
- **`footer`** [BREAKING]: `footer-x` renamed to `footer-horizontal`; `footer-y` renamed to `footer-vertical`
- **`header`** [BREAKING]: `header-body` renamed to `header-content`
- **`hero`** [BREAKING]: `hero-body` renamed to `hero-content`
- **`join`** [BREAKING]: `join-x` renamed to `join-horizontal`; `join-y` renamed to `join-vertical`
- **`menu`** [BREAKING]: `menu-x` renamed to `menu-horizontal`; `menu-y` renamed to `menu-vertical`
- **`modal`** [BREAKING]: `modal-body` renamed to `modal-content`; placement classes renamed — `modal-x-start/center/end` → `modal-start/center/end`; `modal-y-start/center/end` → `modal-top/middle/bottom`
- **`navbar`** [BREAKING]: Placement classes renamed — `navbar-x-start/center/end` → `navbar-start/center/end`; `navbar-y-start/center/end` → `navbar-top/middle/bottom`; `navbar-y-center` → `navbar-middle`
- **`popover`** [BREAKING]: `popover-body` renamed to `popover-content`
- **`tooltip`** [BREAKING]: `tooltip-body` renamed to `tooltip-content`
- **`Independent prefix`** [BREAKING]: Frutjam prefix is now configured separately from Tailwind's own prefix — Tailwind's `prefix(tw)` acts as a variant and requires `tw:` on all utilities in HTML (e.g., `tw:flex`, `tw:btn`), while Frutjam's `prefix: fj` renames Frutjam class names (e.g., `fj-btn`). When both are used together, combine them: `tw:fj-btn`
- **`container`** [BREAKING]: Renamed to `wrapper` to avoid conflict with Tailwind's built-in `container` utility; size variants follow the same pattern — `container-sm` → `wrapper-sm`, `container-full` → `wrapper-full`
- **`popover`**: Popovers without an explicit placement class now auto-flip to stay within the viewport using `position-try-fallbacks`; explicit placement classes (e.g. `popover-top-start`) remain strict and never flip
- **`popover`**: Simplified to use CSS anchor positioning only; removed arrow/caret element and transition complexity

### Removed

- **`blackberry` theme**: Removed — only `snowberry` (light) and `darkberry` (dark) themes ship by default

### Fixed

- **`join`**: Join now works automatically with any element — direction utilities selectively zero only the inner corners adjacent to neighbors, preserving each element's natural `border-radius` without requiring components to opt in
- **`popover`**: Fixed popovers appearing over the trigger button instead of beside it
- **`link`**: Fixed typo in `link-neutral` — `nuetral` corrected to `neutral` in color variable references
- **`alert-pill`**: Fixed shape issue with `alert-pill` not appearing correctly

## [1.11.0] - 2026-03-10

### Added

- **`alert`**: Added a new `alert` component for displaying contextual feedback messages to users
- **`progress`**: Added a new `progress` component

### Changed

- **`drawer`**: remove custom width logic for drawer and drawer-body

## [1.10.1] - 2026-03-02

### Fixed

- **`join`**: Scoped `join-item` radius to component-level variables to prevent global defaults from overriding `.btn`, `.input`, or `.card` styles

## [1.10.0] - 2026-03-02

### Added

- **`join-item`**: Extended `join-item` utility class to support `input` components. This ensures `border-radius` variables are correctly applied to inputs when grouped
- **`btn`**: add active background color when checkbox is checked

### Changed

- **`badge-circle`**: Removed `width` and `height` to allow flexible sizing
- **`input`**: Changed from `outline` to `border`. This ensures the input and button maintain a perfectly synchronized height and stroke-line when grouped

### Fixed

- **`badge`**: Fix incorrect default padding size in `badge-square` and `badge-circle`
- **`tooltip-body`**: Rename CSS variable to avoid conflict with utility class name

## [1.9.1] - 2026-02-21

### Fixed

- **`btn-circle`**: fixed incorrect variable assignment that caused shape rendering failure

## [1.9.0] - 2026-02-20

### Added

- **`prose-frutjam`**: Introduced `.prose-frutjam`, a new typography utility that bridges `@tailwindcss/typography` with the Frutjam theme
- **`doc`**: Added [Typography Docs](https://frutjam.com/docs/typography) page

### Changed

- **`typography`**: Adjusted line-height: tight (1.15) for heading utility and relaxed (1.6) for para utility

## [1.8.0] - 2026-02-05

### Added

- **`btn`**: Added CSS-based auto color-contrast fallback for buttons using `color-contrast()` to ensure readable text when `--color-on-btn` is not explicitly defined
- **`btn`**: Added user-select: none to the base button to ensure it looks consistent across browsers.
- **`join`**: Added a new join component for grouping other components (e.g., Button, Card).

### Changed

- **`accordion`**: Improved accordion UX by limiting pointer cursor to summary
- **`menu`**: Removed default padding from the menu
- **`menu`**: Added `margin-block-start` to `ul` and `li` elements in the menu
- **`menu`**: Excluded the first `li` child from the added `margin-block-start`
- **`btn`**: Improved button hover and unhover smoothness with refined transition timing
- **`btn`**:Refined hover background behavior to avoid abrupt color changes
- **`btn`**: Changed from outline to border for better visual consistency
- **`cdn`**: refactor: separate responsive and non-responsive utilities

### Fixed

- **`accordion`**: Improved chevron icon alignment to be vertically centered
- **`menu`**: Apply `margin-block-start` only when a popover position is set
- **`btn`**: Better disabled state (50% opacity instead of 20% - more accessible)
- **`table`**: override UA th alignment and use logical start

## [1.7.0] - 2026-01-14

### Added

- **`menu`**: Add `cursor: pointer` to `menu-item`
- **`popover`**: Added new `popover` component with click and hover support

### Changed

- **`core`**: Replace physical CSS properties with logical ones for LTR/RTL
- **`breadcrumb`**: Changed breadcrumb separator icon color to `--color-on-base`

### Fixed

- **`card`**: Remove overflow:hidden to allow content overflow
- **`accordion`**: Prevent chevron from being cut off on small screens or long text
- **`accordion`**: Reduce chevron icon size for better fit
- **`accordion`**: Fixed accordion top margin not applying in the menu

## [1.6.0] - 2026-01-08

### Added

- **`cdn`**: Add breakpoint variants to all CDN classes
- **`badge`**: Added new `badge-pill` utility class

### Changed

- **`menu`**: Set the menu component content color to the base color

### Fixed

- **`accordion`**: Restored padding behavior in the accordion component: Padding is applied when `accordion-flush` is not used, and padding is removed when `accordion-flush` is applied.
- **`menu`**: Add the `menu-disabled` and `menu-active` classes to the safelist
- **`menu`**: Fixed alignment issues in the menu component when using icons with text, ensuring icons and labels appear on the same line
- **`accordion`**: align summary icon and text to start with arrow at end
- **`badge`**: Fixed `badge-circle` utility not rendering as a full circle when applied

## [1.5.0] - 2026-01-06

### Removed

- **`menu`**: Removed submenu utility to simplify the menu component implementation

### Fixed

- **`accordion`**: Adjusted accordion padding to ensure better alignment with other components, such as the menu, without disrupting their layout
- **`menu`**: Improved component alignment for better consistency

## [1.4.0] - 2026-01-06

### Added

- **`menu`**: Introduced `menu-item` class for the `menu` component to improve menu structure and styling

### Changed

- **`accordion`**: Implement accordion chevron icon using pure CSS to ensure theme color consistency

### Removed

- **`sidebar`**: Remove defualt padding in `sidebar` component

## [1.3.0] - 2026-01-05

### Added

- **`accordion`**: Introduced `accordion-body` utility to wrap content and improve separation within accordion sections
- **`menu`**: New `submenu` class for the `menu` component to support nested menu items

### Changed

- **`accordion`**: `accordion-flush` utility: removed padding and set font-weight to normal
- **`accordion`**: Removed the default background color from `accordion`.
- **`accordion`**: Updated the `details` element to span the full width of its container.
- **`accordion`**: Improved padding to better align with other components such as `menu`.
- **`menu`**: Overall structure and styling of the `menu` component for better usability and visual consistency.
- **`menu`**: Alignment and integration of `menu` component with `accordion` component for seamless collapse/expand behavior within nested menus.

### Fixed

- **`accordion`**: Accordion border and padding for nested accordions:
  - Apply border only to top-level accordion (prevent border on nested accordions)
  - Add padding to first-level accordion-body and summary only, removing it from nested items
  - Ensure nested details and summaries do not inherit styles from parent accordion
- **`accordion`**: Removed top padding from the first `<summary>` tag in the `accordion-flush` to improve visual consistency

## [1.2.0] - 2025-12-30

### Added

- **`menu`**: Added `Menu` component with vertical/horizontal layouts and nested submenu support
- **`tooltip`**: Added `Tooltip` component
- **`accordion`**: Add `.accordion-flush` utility to `accordion` component to remove default border

## [1.1.0] - 2025-12-18

### Added

- **`table`**: `table-hover` utility to highlight rows on mouseover.
- **`table`**: `table-zebra` as a shorthand for standard row-based striping.
- **`table`**: `table-zebra-rows` and `table-zebra-cols` for explicit horizontal or vertical striping.
- **`table`**: `table-pin-rows` and `table-pin-cols` for sticky headers and fixed-position columns.
- **`table`**: `table-{xs|sm|md|lg|xl}` for controlling cell padding and font sizes.
- **`radio`**: Added a new Radio component for user selection

### Fixed

- **`header`**: Fix header width to span full screen
- **`card`**: Fixes the card-body text color issue when the `card-{color}` theme utility class is applied, ensuring the text color matches the card theme.
- **`checkbox`**: Corrected variable assignment for `checkbox-rounded`, `checkbox-circle`, and `checkbox-square` utilities, ensuring proper border radius is applied.

## [1.0.0] - 2025-12-03

### Added

- **Prebuilt UI Components** — Ready-to-use components like Buttons, Modals, Accordions, Badges, Cards, Breadcrumbs, Checkboxes, and more.
- **Flexible Theme System** — Multiple built-in themes (Light, Dark, etc.) plus full support for creating custom themes via CSS variables.
- **RTL & Responsive Support** — Out-of-the-box support for right-to-left languages and mobile-first responsive layouts.
- **Accessibility-First Design** — Components built with semantic HTML and accessibility best practices for inclusive, WCAG-friendly interfaces.
- **SEO-Friendly & Standards-Compliant** — Clean, valid HTML and semantic markup for better SEO and W3C compatibility.
- **Tailwind CSS Integration** — Seamless integration with Tailwind CSS with minimal setup.
- **Markdown Editor Plugin** — Built-in plugin support, including a theme-aware Markdown editor for rich text content.
- **Developer-Friendly & Extensible** — Minimal setup, flexible customization, and full control without relying on heavy JavaScript.

## [2.7.1-beta.1] - 2025-10-19

- Fixes drawer width when no placement utility is assigned with the drawer component

## [2.7.1-beta.0] - 2025-10-19

### Added

- Introduced new `divider-info` variant for UI divider styling

### Fixed

- Fixes "Unexpected token CurlyBracketBlock" warning
- Add missing semicolon in the CSS for the `.input-disable` class
- Fixes drawer width when no placement utility is assigned with the drawer component

## [2.7.0-beta.1] - 2025-09-24

### Fixed

- Corrected incorrect variable assignment for divider color

## [2.7.0-beta.0] - 2025-09-24

### Added

- You can now import all safelists using `import 'frutjam/safelist'`. This makes it easier to generate and use all Frutjam utility classes, especially when working with Markdown content or static analysis tools.
- Added support for `card-{primary, secondary, accent, info, neutral, success, warning, error}` utility classes to style cards with semantic colors.

## [2.6.0-beta.0] - 2025-08-21

### Added

- Added new `table` component for displaying tabular data.
- chore: update preflight to improve base styling and consistency

## [2.5.0-beta.7] - 2025-08-11

### Fixed

- Corrects misassigned target classes for dropdown-body

## [2.5.0-beta.6] - 2025-08-11

### Changed

- reduce sidebar padding for improved layout spacing

### Fixed

- fix(drawer): enable scroll on drawer-body when content overflows
- fix: prevent sidebar content from being cut off when scrolling to bottom by adjusting max-height
- Fixed issue where default checkbox outline was not visible in dark mode.

## [2.5.0-beta.5] - 2025-08-08

### Fixed

- Corrects the size of the `container-full` utility.

## [2.5.0-beta.4] - 2025-08-07

### Fixed

- Corrects the size of the `container` utility.

## [2.5.0-beta.3] - 2025-08-06

### Fixed

- TailwindCSS prefix issue: Nested utility classes inside components were not being automatically prefixed when using the `tw` prefix. A temporary patch was applied using a class attribute selector workaround until an official fix is released by TailwindCSS.

## [2.5.0-beta.2] - 2025-08-03

### Changed

- Removed default surface-md size when no size is assigned; now only the assigned size takes effect

## [2.5.0-beta.1] - 2025-08-02

### Changed

- This update helps to simplify the button component's structure and behavior, improving flexibility for customization and reducing unnecessary styles

## [2.5.0-beta.0] - 2025-08-02

### Added

- Utility levels: `surface-1`, `surface-2`, and base `surface` 
- Size variants: `surface-sm`, `surface-md`, ..., `surface-xl` 
- Border styles: `surface-outline` and `surface-dashed` 
- `surface-rounded` to apply global `border-radius` style

### Fixed

- Corrected file paths for 'main', 'browser', and 'styles' in package.json

### Changed

- Restructured `surface` from a utility to a standalone component 
- refactor: align card border color with global style
- Disabled automatic source detection and limited CSS processing to the src folder to avoid including unnecessary styles
- CDN-ready CSS without preflight
- Restructured code for improved organization and readability

## [2.4.0-beta.0] - 2025-07-31

### Added

- Introducing new utilities: `surface` (base), `surface-1`, and `surface-2`

## [2.3.0-beta.1] - 2025-07-31

### Added

- Added base styling for the `<code>` element

### Fixed

- fix: add missing `container` utility (same as `container-md`)
- The `container` class was broken due to a naming conflict with Tailwind CSS’s `container` variable. This issue was resolved by prefixing the internal `container` variable with `ui`, avoiding the conflict.

## [2.3.0-beta.0] - 2025-07-30

### Added

- Added background color to footer using the `--color-base` variable in preflight
- Introduces `focus-or-within` variant to apply styles on `:focus` or `:focus-within`
- Added a new dropdown component currently in experimental stage

### Changed

- Refactor: create separate `navbar-list` class to improve editor support and highlight while typing
- feat: set accordion to full width for improved layout
- The container is now considered a utility. Use classes like `container-lg` instead of `container container-lg`
- Changed base color in darkberry theme to optimize user experience in low-light conditions

### Fixed

- Added `width` and `height` to the divider base component to fix layout issues; the divider now occupies the intended space and is no longer affected by `align-items: center` on the parent.
- The `align-self: flex-start` rule was preventing buttons from being vertically centered when their parent had `align-items: center`. Removing it allows proper alignment in those cases.
- Corrected the modal component to use a valid CSS opacity value

## [2.2.0-beta.0] - 2025-07-25

### Added

- Applied `--color-base` as the background color to the main element
- Added the default color for `<p>` tags in the preflight styles to match the UI's design consistency

### Removed

- Revised the `heading` and `para` utility to remove the fixed color, allowing user-defined colors to be applied more easily without needing !important
- Removed the `color` property from the child elements of the `<details>` in the accordion component. Now, the color is inherited from the root to ensure consistency with the UI and maintain a cohesive design throughout
- Removed the `background-color` and `padding-top` from the `summary` inside the `<p>` tag in the accordion component to improve the UI design

## [2.1.0-beta.0] - 2025-07-24

### Changed

- `nav-list` has been renamed to `navbar-list` to align with the navbar component and eliminate confusion
- Enable dark variant using data-theme attribute instead of media query
- Adjust the shade to achieve a balanced and cohesive color palette
- Replaced fixed line-heights with font-size-based line-heights for all button sizes in the `btn` component to ensure consistent vertical alignment and better scalability across font sizes
- Enhanced soft color appearance across dark and light themes

### Fixed

- fix: ensure fallback snowberry theme doesn't override color variables when a data-theme is specified
- Fixed incorrect badge line-height that resulted in incorrect badge sizes

## [2.0.0-beta.0] - 2025-07-23

### Added

- Components and utility classes now support prefixes. Example usage: `tw:btn`, `tw:btn-primary`
  Configured via: `@import "tailwindcss" prefix(tw)`
- Expanded typography utilities with heading-[{size}] and para-[{size}] for arbitrary size support
- A CDN version of the CSS is now available for fast and easy integration without local setup

### Changed

- Now only base colors like `--color-primary` and `--color-on-primary` need to be defined; the library automatically generates shades from `50` to `950`
- Now, simply set a single `border-radius` value in the theme; the Frutjam library automatically applies and adjusts radius values across components for optimal UI consistency
- `nav` has been renamed to `navbar` for improved clarity and consistency

### Removed

- Removed manual border-radius variables for individual components (`--radius-btn`, `--radius-input`, `--radius-checkbox`, etc.)
- Removed manual color shade variables like `--primary-100` to `--primary-950`, `--secondary-100` to `--secondary-950`, etc.
- Deprecated and removed the surface component; use bg-primary-{50..950} instead

---

[Unreleased]: https://github.com/nezanuha/frutjam/compare/v4.0.0-beta.4...HEAD
[4.0.0-beta.4]: https://github.com/nezanuha/frutjam/compare/v4.0.0-beta.3...v4.0.0-beta.4
[4.0.0-beta.3]: https://github.com/nezanuha/frutjam/compare/v4.0.0-beta.2...v4.0.0-beta.3
[4.0.0-beta.2]: https://github.com/nezanuha/frutjam/compare/v4.0.0-beta.1...v4.0.0-beta.2
[4.0.0-beta.1]: https://github.com/nezanuha/frutjam/compare/v2.5.2...v4.0.0-beta.1
[2.5.2]: https://github.com/nezanuha/frutjam/compare/v2.5.1...v2.5.2
[2.5.1]: https://github.com/nezanuha/frutjam/compare/v2.5.0...v2.5.1
[2.5.0]: https://github.com/nezanuha/frutjam/compare/v2.4.3...v2.5.0
[2.4.3]: https://github.com/nezanuha/frutjam/compare/v2.4.2...v2.4.3
[2.4.2]: https://github.com/nezanuha/frutjam/compare/v2.4.1...v2.4.2
[2.4.1]: https://github.com/nezanuha/frutjam/compare/v2.4.0...v2.4.1
[2.4.0]: https://github.com/nezanuha/frutjam/compare/v2.3.0...v2.4.0
[2.3.0]: https://github.com/nezanuha/frutjam/compare/v2.2.6...v2.3.0
[2.2.6]: https://github.com/nezanuha/frutjam/compare/v2.2.5...v2.2.6
[2.2.5]: https://github.com/nezanuha/frutjam/compare/v2.2.4...v2.2.5
[2.2.4]: https://github.com/nezanuha/frutjam/compare/v2.2.3...v2.2.4
[2.2.3]: https://github.com/nezanuha/frutjam/compare/v2.2.2...v2.2.3
[2.2.2]: https://github.com/nezanuha/frutjam/compare/v2.2.1...v2.2.2
[2.2.1]: https://github.com/nezanuha/frutjam/compare/v2.2.0...v2.2.1
[2.2.0]: https://github.com/nezanuha/frutjam/compare/v2.1.2...v2.2.0
[2.1.2]: https://github.com/nezanuha/frutjam/compare/v2.1.1...v2.1.2
[2.1.1]: https://github.com/nezanuha/frutjam/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/nezanuha/frutjam/compare/v2.0.6...v2.1.0
[2.0.5]: https://github.com/nezanuha/frutjam/compare/v2.0.5...v2.0.6
[2.0.5]: https://github.com/nezanuha/frutjam/compare/v2.0.4...v2.0.5
[2.0.4]: https://github.com/nezanuha/frutjam/compare/v2.0.3...v2.0.4
[2.0.3]: https://github.com/nezanuha/frutjam/compare/v2.0.2...v2.0.3
[2.0.2]: https://github.com/nezanuha/frutjam/compare/v2.0.1...v2.0.2
[2.0.1]: https://github.com/nezanuha/frutjam/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/nezanuha/frutjam/compare/v1.11.0...v2.0.0
[1.11.0]: https://github.com/nezanuha/frutjam/compare/v1.10.1...v1.11.0
[1.10.1]: https://github.com/nezanuha/frutjam/compare/v1.10.0...v1.10.1
[1.10.0]: https://github.com/nezanuha/frutjam/compare/v1.9.1...v1.10.0
[1.9.1]: https://github.com/nezanuha/frutjam/compare/v1.9.0...v1.9.1
[1.9.0]: https://github.com/nezanuha/frutjam/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/nezanuha/frutjam/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/nezanuha/frutjam/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/nezanuha/frutjam/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/nezanuha/frutjam/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/nezanuha/frutjam/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/nezanuha/frutjam/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/nezanuha/frutjam/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/nezanuha/frutjam/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/nezanuha/frutjam/compare/v2.7.1-beta.1...v1.0.0
[2.7.1-beta.1]: https://github.com/nezanuha/frutjam/compare/v2.7.1-beta.0...v2.7.1-beta.1
[2.7.1-beta.0]: https://github.com/nezanuha/frutjam/compare/v2.7.0-beta.1...v2.7.1-beta.0
[2.7.0-beta.1]: https://github.com/nezanuha/frutjam/compare/v2.7.0-beta.0...v2.7.0-beta.1
[2.7.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v2.6.0-beta.0...v2.7.0-beta.0
[2.6.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v2.5.0-beta.7...v2.6.0-beta.0
[2.5.0-beta.7]: https://github.com/nezanuha/frutjam/compare/v2.5.0-beta.6...v2.5.0-beta.7
[2.5.0-beta.6]: https://github.com/nezanuha/frutjam/compare/v2.5.0-beta.5...v2.5.0-beta.6
[2.5.0-beta.5]: https://github.com/nezanuha/frutjam/compare/v2.5.0-beta.4...v2.5.0-beta.5
[2.5.0-beta.4]: https://github.com/nezanuha/frutjam/compare/v2.5.0-beta.3...v2.5.0-beta.4
[2.5.0-beta.3]: https://github.com/nezanuha/frutjam/compare/v2.5.0-beta.2...v2.5.0-beta.3
[2.5.0-beta.2]: https://github.com/nezanuha/frutjam/compare/v2.5.0-beta.1...v2.5.0-beta.2
[2.5.0-beta.1]: https://github.com/nezanuha/frutjam/compare/v2.5.0-beta.0...v2.5.0-beta.1
[2.5.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v2.4.0-beta.0...v2.5.0-beta.0
[2.4.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v2.3.0-beta.1...v2.4.0-beta.0
[2.3.0-beta.1]: https://github.com/nezanuha/frutjam/compare/v2.3.0-beta.0...v2.3.0-beta.1
[2.3.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v2.2.0-beta.0...v2.3.0-beta.0
[2.2.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v2.1.0-beta.0...v2.2.0-beta.0
[2.1.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v2.0.0-beta.0...v2.1.0-beta.0
[2.0.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v1.5.0-beta.0...v2.0.0-beta.0
[1.5.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v1.4.0-beta.0...v1.5.0-beta.0
[1.4.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v1.3.0-beta.0...v1.4.0-beta.0
[1.3.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v1.2.0-beta.0...v1.3.0-beta.0
[1.2.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v1.1.0-beta.0...v1.2.0-beta.0
[1.1.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v1.0.0-beta.0...v1.1.0-beta.0
[1.0.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v0.14.0-beta.0...v1.0.0-beta.0
[0.14.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v0.13.0-beta.0...v0.14.0-beta.0
[0.13.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v0.12.0-beta.0...v0.13.0-beta.0
[0.12.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v0.11.0-beta.0...v0.12.0-beta.0
[0.11.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v0.10.0-beta.2...v0.11.0-beta.0
[0.10.0-beta.2]: https://github.com/nezanuha/frutjam/compare/v0.10.0-beta.1...v0.10.0-beta.2
[0.10.0-beta.1]: https://github.com/nezanuha/frutjam/compare/v0.10.0-beta.0...v0.10.0-beta.1
[0.10.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v0.9.0-beta.0...v0.10.0-beta.0
[0.9.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v0.8.1-beta.6...v0.9.0-beta.0
[0.8.1-beta.6]: https://github.com/nezanuha/frutjam/compare/v0.8.1-beta.5...v0.8.1-beta.6
[0.8.1-beta.5]: https://github.com/nezanuha/frutjam/compare/v0.8.1-beta.4...v0.8.1-beta.5
[0.8.1-beta.4]: https://github.com/nezanuha/frutjam/compare/v0.8.1-beta.3...v0.8.1-beta.4
[0.8.1-beta.3]: https://github.com/nezanuha/frutjam/compare/v0.8.1-beta.2...v0.8.1-beta.3
[0.8.1-beta.2]: https://github.com/nezanuha/frutjam/compare/v0.8.1-beta.1...v0.8.1-beta.2
[0.8.1-beta.1]: https://github.com/nezanuha/frutjam/compare/v0.8.1-beta.0...v0.8.1-beta.1
[0.8.1-beta.0]: https://github.com/nezanuha/frutjam/compare/v0.8.0-beta.4...v0.8.1-beta.0
[0.8.0-beta.4]: https://github.com/nezanuha/frutjam/compare/v0.8.0-beta.3...v0.8.0-beta.4
[0.8.0-beta.3]: https://github.com/nezanuha/frutjam/compare/v0.8.0-beta.2...v0.8.0-beta.3
[0.8.0-beta.2]: https://github.com/nezanuha/frutjam/compare/v0.8.0-beta.1...v0.8.0-beta.2
[0.8.0-beta.1]: https://github.com/nezanuha/frutjam/compare/v0.8.0-beta.0...v0.8.0-beta.1
[0.8.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v0.7.0-beta.5...v0.8.0-beta.0
[0.7.0-beta.5]: https://github.com/nezanuha/frutjam/compare/v0.7.0-beta.4...v0.7.0-beta.5
[0.7.0-beta.4]: https://github.com/nezanuha/frutjam/compare/v0.7.0-beta.3...v0.7.0-beta.4
[0.7.0-beta.3]: https://github.com/nezanuha/frutjam/compare/v0.7.0-beta.2...v0.7.0-beta.3
[0.7.0-beta.2]: https://github.com/nezanuha/frutjam/compare/v0.7.0-beta.1...v0.7.0-beta.2
[0.7.0-beta.1]: https://github.com/nezanuha/frutjam/compare/v0.7.0-beta.0...v0.7.0-beta.1
[0.7.0-beta.0]: https://github.com/nezanuha/frutjam/compare/v0.7.0-alpha.0...v0.7.0-beta.0
[0.7.0-alpha.0]: https://github.com/nezanuha/frutjam/compare/v0.6.0-alpha.2...v0.7.0-alpha.0
[0.6.0-alpha.2]: https://github.com/nezanuha/frutjam/compare/v0.6.0-alpha.1...v0.6.0-alpha.2
[0.6.0-alpha.1]: https://github.com/nezanuha/frutjam/compare/v0.5.0-alpha.1...v0.6.0-alpha.1
[0.5.0-alpha.1]: https://github.com/nezanuha/frutjam/compare/v0.5.0-alpha.0...v0.5.0-alpha.1
[0.5.0-alpha.0]: https://github.com/nezanuha/frutjam/compare/v0.4.0-alpha.1...v0.5.0-alpha.0
[0.4.0-alpha.1]: https://github.com/nezanuha/frutjam/compare/v0.4.0-alpha.0...v0.4.0-alpha.1
[0.4.0-alpha.0]: https://github.com/nezanuha/frutjam/compare/v0.3.0-alpha.3...v0.4.0-alpha.0
[0.3.0-alpha.3]: https://github.com/nezanuha/frutjam/compare/v0.3.0-alpha.2...v0.3.0-alpha.3
[0.3.0-alpha.2]: https://github.com/nezanuha/frutjam/compare/v0.3.0-alpha.1...v0.3.0-alpha.2
[0.3.0-alpha.1]: https://github.com/nezanuha/frutjam/compare/v0.2.0-alpha.4...v0.3.0-alpha.1
[0.2.0-alpha.4]: https://github.com/nezanuha/frutjam/compare/v0.1.1-alpha.4...v0.2.0-alpha.4
[0.1.1-alpha.4]: https://github.com/nezanuha/frutjam/compare/v0.1.1-alpha.3...v0.1.1-alpha.4
[0.1.1-alpha.3]: https://github.com/nezanuha/frutjam/compare/v0.1.1-alpha.2...v0.1.1-alpha.3
[0.1.1-alpha.2]: https://github.com/nezanuha/frutjam/compare/v0.1.1-alpha.1...v0.1.1-alpha.2
[0.1.1-alpha.1]: https://github.com/nezanuha/frutjam/compare/v0.1.0-alpha.1...v0.1.1-alpha.1
[0.1.0-alpha.1]: https://github.com/nezanuha/frutjam/compare/v0.0.8-alpha.2...v0.1.0-alpha.1
[0.0.8-alpha.2]: https://github.com/nezanuha/frutjam/compare/v0.0.8-alpha.1...v0.0.8-alpha.2
[0.0.8-alpha.1]: https://github.com/nezanuha/frutjam/compare/v0.0.5...v0.0.8-alpha.1
[0.0.5]: https://github.com/nezanuha/frutjam/releases/tag/v0.0.5