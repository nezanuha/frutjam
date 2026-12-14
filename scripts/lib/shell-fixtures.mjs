/**
 * Pages built on app-shell, for scripts/shell.test.mjs: a docs layout (banner,
 * header, popover sidebar with collapsible groups, main, aside with a table of
 * contents) and a dashboard layout (full-height sidebar with sections, icons,
 * a badge, a nested group and a footer; an empty state in main). Frutjam
 * classes only, plus inline styles: the CDN bundle carries no Tailwind
 * utilities.
 */
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${d}</svg>`;
export const ICON = {
  menu: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  close: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  search: svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),
  info: svg('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>'),
  home: svg('<path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6a2 2 0 0 1 .7 1.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  inbox: svg('<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>'),
  folder: svg('<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>'),
  key: svg('<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>'),
  users: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M4.2 4.2l2.9 2.9M16.9 16.9l2.9 2.9M1 12h4M19 12h4"/>'),
};

const lorem = 'Lorem ipsum dolor sit amet consectetur. Lorem massa pellentesque duis nulla non nulla faucibus. Amet consectetur purus ultricies diam sit. Orci vel lectus auctor etiam viverra netus. Venenatis sit hendrerit sit vulputate morbi nibh tellus diam.';

export const SECTIONS = [
  ['access', 'Access vault secrets'],
  ['manage', 'Manage your vault key'],
  ['add', 'Add, edit, and use vault key'],
  ['availability', 'Feature availability'],
  ['troubleshoot', 'Troubleshoot vault secret'],
  ['integrations', 'Vault integrations'],
];

const GROUPS = ['Get Started', 'Send Requests', 'Tests & Scripts', 'Collections', 'Flows', 'Collaborate'];
const MANY = Array.from({ length: 24 }, (_, i) => `Topic ${i + 1}`);

/**
 * The docs layout. `sidebar: false` and `aside: false` leave the slot out;
 * `popover: false` makes the sidebar a plain element (stacked on a phone).
 * `current` is the toc link the server marks with aria-current.
 */
export function docsShell({ banner = true, sidebar = true, aside = true, popover = true, current = 'manage', spy = true } = {}) {
  const nav = `
  <aside id="docs-nav" class="app-shell-sidebar sidebar"${popover ? ' popover' : ''} aria-label="Documentation" data-slot="sidebar">
    <div class="sidebar-header">
      ${popover ? `<button type="button" class="app-shell-toggle btn btn-ghost btn-sm btn-circle" popovertarget="docs-nav" popovertargetaction="hide" aria-label="Close navigation" autofocus data-close>${ICON.close}</button>` : ''}
      <h2 class="heading-xl" style="margin:0">Intro to API Platform</h2>
      <label class="input input-pill"><input type="search" placeholder="Search anything..." aria-label="Search the docs">${ICON.search}</label>
    </div>
    <nav class="sidebar-nav" aria-label="Documentation" data-part="nav">
      <details class="sidebar-group" name="docs-nav" open data-group="intro">
        <summary data-probe="summary">Introduction</summary>
        <ul class="sidebar-sub">
          <li><a class="sidebar-item" href="#overview" data-probe="item">Overview</a></li>
          <li><a class="sidebar-item" href="#resources" aria-current="page" data-probe="current">Resources</a></li>
          <li><a class="sidebar-item" href="#feedback">Feedback</a></li>
          <li><a class="sidebar-item sidebar-item-active" href="#troubleshooting" data-probe="current-class">Troubleshooting</a></li>
          <li><a class="sidebar-item" href="#false" aria-current="false" data-probe="current-false">Not current</a></li>
          ${MANY.map((t) => `<li><a class="sidebar-item" href="#">${t}</a></li>`).join('')}
        </ul>
      </details>
      ${GROUPS.map((g, i) => `<details class="sidebar-group" name="docs-nav" data-group="g${i}"><summary>${g.replace('&', '&amp;')}</summary><ul class="sidebar-sub"><li><a class="sidebar-item" href="#">${g.replace('&', '&amp;')} overview</a></li><li><a class="sidebar-item" href="#">Reference</a></li></ul></details>`).join('')}
    </nav>
  </aside>`;

  const toc = `
  <aside class="app-shell-aside" aria-label="On this page" data-slot="aside">
    <nav class="toc toc-rail${spy ? ' toc-spy' : ''}" aria-labelledby="toc-title" data-part="toc">
      <h2 class="toc-title" id="toc-title">On this page</h2>
      <ul class="toc-list">
        ${SECTIONS.map(([id, label]) => `<li><a class="toc-link" href="#${id}"${id === current ? ' aria-current="location"' : ''} data-toc="${id}">${label}</a>${id === 'manage' ? '<ul class="toc-list"><li><a class="toc-link" href="#rotate" data-toc="rotate">Rotate a key</a></li></ul>' : ''}</li>`).join('')}
      </ul>
    </nav>
    <div style="padding:1.5rem">
      <div class="empty-state empty-state-dashed" data-part="aside-empty">
        <div class="empty-state-icon">${ICON.key}</div>
        <p class="empty-state-description">No saved snippets yet.</p>
      </div>
    </div>
  </aside>`;

  return `
<div class="app-shell" data-shell>
  ${banner ? `<div class="app-shell-banner" data-slot="banner">
    <div class="banner banner-primary" role="region" aria-label="Announcement" data-part="banner">
      <dialog class="banner-state" open data-banner-state><form method="dialog" id="banner-v3"></form></dialog>
      ${ICON.info}
      <p class="banner-content">Version 3 is out. <a href="#">Read the migration guide</a>.</p>
      <button type="submit" form="banner-v3" class="banner-dismiss" aria-label="Dismiss" data-probe="dismiss" data-dismiss>${ICON.close}</button>
    </div>
  </div>` : ''}
  <header class="app-shell-header" data-slot="header">
    <div class="header-start">
      ${sidebar && popover ? `<button type="button" class="app-shell-toggle btn btn-ghost btn-sm btn-circle" popovertarget="docs-nav" aria-label="Navigation" data-toggle data-probe="toggle">${ICON.menu}</button>` : ''}
      <a href="#" class="avatar avatar-primary avatar-rounded avatar-sm" aria-label="Acme home" data-first>A</a>
    </div>
    <div class="header-end">
      <a href="#" class="btn btn-primary btn-sm btn-pill">API Integration</a>
    </div>
  </header>
  ${sidebar ? nav : ''}
  <main class="app-shell-main" data-slot="main">
    <h1 class="heading-1" style="margin:0" tabindex="-1" data-main-first>Acme API documentation overview</h1>
    <a href="#access" data-main-link>Jump to the first section</a>
    ${SECTIONS.map(([id, label]) => `<section style="min-block-size:70vh"><h2 class="heading-2" id="${id}">${label}</h2><p class="para-md">${lorem}</p>${id === 'manage' ? `<h3 class="heading-3" id="rotate">Rotate a key</h3><p class="para-md">${lorem}</p>` : ''}</section>`).join('')}
    <div class="banner banner-inset" role="region" aria-label="New features" data-part="banner-inset">
      <dialog class="banner-state" open><form method="dialog" id="banner-features"></form></dialog>
      ${ICON.info}
      <p class="banner-content">Learn about our new features, updated daily.</p>
      <div class="banner-actions"><a href="#" class="btn btn-neutral btn-sm btn-pill">Learn more</a></div>
      <button type="submit" form="banner-features" class="banner-dismiss" aria-label="Dismiss">${ICON.close}</button>
    </div>
  </main>
  ${aside ? toc : ''}
  <footer class="app-shell-footer" data-slot="footer"><p class="para-sm" style="margin:0">© Acme</p></footer>
</div>`;
}

/** The dashboard layout: a full-height sidebar beside the header. */
export function dashboardShell() {
  return `
<div class="app-shell app-shell-sidebar-full" data-shell>
  <header class="app-shell-header" data-slot="header">
    <div class="header-start">
      <button type="button" class="app-shell-toggle btn btn-ghost btn-sm btn-circle" popovertarget="app-nav" aria-label="Navigation" data-toggle>${ICON.menu}</button>
      <h1 class="heading-md" style="margin:0">API keys</h1>
    </div>
    <div class="header-end"><a href="#" class="btn btn-primary btn-sm">Create key</a></div>
  </header>
  <aside id="app-nav" class="app-shell-sidebar sidebar" popover aria-label="Main" data-slot="sidebar">
    <div class="sidebar-header">
      <button type="button" class="app-shell-toggle btn btn-ghost btn-sm btn-circle" popovertarget="app-nav" popovertargetaction="hide" aria-label="Close navigation" autofocus data-close>${ICON.close}</button>
      <a href="#" class="avatar avatar-primary avatar-rounded avatar-sm" aria-label="Acme home">A</a>
    </div>
    <nav class="sidebar-nav" aria-label="Main">
      <div class="sidebar-section">
        <ul class="sidebar-list">
          <li><a class="sidebar-item" href="#" data-probe="icon-item">${ICON.home}Overview</a></li>
          <li><a class="sidebar-item" href="#">${ICON.inbox}Inbox<span class="badge badge-sm badge-primary badge-soft">12</span></a></li>
          <li>
            <details open data-group="projects">
              <summary class="sidebar-item" data-probe="nested-summary">${ICON.folder}Projects</summary>
              <ul class="sidebar-sub">
                <li><a class="sidebar-item" href="#">Alpha</a></li>
                <li><a class="sidebar-item" href="#" aria-current="page" data-probe="nested-current">Beta</a></li>
              </ul>
            </details>
          </li>
          <li><a class="sidebar-item" href="#" aria-current="page" data-probe="list-current">${ICON.key}API keys</a></li>
          <li><a class="sidebar-item" href="#" aria-disabled="true" data-probe="disabled">${ICON.users}Members</a></li>
        </ul>
      </div>
      <div class="sidebar-section">
        <h2 class="sidebar-title" id="nav-settings" data-probe="title">Settings</h2>
        <ul class="sidebar-list" aria-labelledby="nav-settings">
          <li><a class="sidebar-item" href="#">${ICON.settings}General</a></li>
          <li><a class="sidebar-item" href="#">${ICON.users}Team</a></li>
        </ul>
      </div>
    </nav>
    <div class="sidebar-footer"><span class="para-sm">Signed in as Ada</span></div>
  </aside>
  <main class="app-shell-main" data-slot="main">
    <div class="empty-state empty-state-dashed" data-part="empty">
      <div class="empty-state-icon">${ICON.key}</div>
      <h2 class="empty-state-title" data-probe="empty-title">No API keys yet</h2>
      <p class="empty-state-description" data-probe="empty-desc">Create a key to call the API from your own code. You can revoke it at any time.</p>
      <div class="empty-state-actions"><a class="btn btn-primary btn-sm" href="#" data-probe="empty-action">Create key</a><a class="btn btn-ghost btn-sm" href="#">Read the guide</a></div>
    </div>
  </main>
  <footer class="app-shell-footer" data-slot="footer"><p class="para-sm" style="margin:0">© Acme</p></footer>
</div>`;
}

/** A whole page: the built CSS (inlined, so every engine reads it the same way), a theme and a direction. */
export const shellPage = (css, body, { theme = 'light', dir = 'ltr' } = {}) => `<!doctype html>
<html lang="${dir === 'rtl' ? 'ar' : 'en'}" dir="${dir}" data-theme="${theme}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}</style><style>body{margin:0}</style></head>
<body>${body}</body></html>`;
