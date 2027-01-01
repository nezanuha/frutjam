/**
 * The test runner behind `npm test` and `npm run test:full`.
 *
 *   npm test            every scripts/*.test.mjs, browser tests in Chromium
 *                       only, without the WCAG sweep of every documented
 *                       example. Fast enough to run on every change.
 *   npm run test:full   the browser suites (wcag, shell, overlays, dark,
 *                       forms) in Chromium, Firefox and WebKit, with the
 *                       full WCAG sweep. Every engine has to start: a missing one fails
 *                       instead of being skipped
 *                       (`npx playwright install --with-deps firefox webkit`).
 *
 * Both need `npm run build` first. WCAG_ENGINES, SHELL_ENGINES,
 * OVERLAY_ENGINES, DARK_ENGINES, FORMS_ENGINES and WCAG_COMPONENTS set by
 * hand still apply.
 */
import { spawnSync } from 'node:child_process';

const full = process.argv.includes('--full');
const env = { ...process.env };
let files;
if (full) {
  env.TEST_FULL = '1';
  files = ['scripts/wcag.test.mjs', 'scripts/shell.test.mjs', 'scripts/overlays.test.mjs', 'scripts/dark.test.mjs', 'scripts/forms.test.mjs'];
} else {
  env.WCAG_ENGINES ??= 'chromium';
  env.SHELL_ENGINES ??= 'chromium';
  env.OVERLAY_ENGINES ??= 'chromium';
  env.DARK_ENGINES ??= 'chromium';
  env.FORMS_ENGINES ??= 'chromium';
  files = ['scripts/*.test.mjs'];
}
const r = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit', env });
process.exit(r.status ?? 1);
