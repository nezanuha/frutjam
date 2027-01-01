/**
 * Every browser test runs as a desktop with a mouse.
 *
 * A browser reports (hover: hover) and (pointer: fine) only when it finds a
 * mouse. Headless on a Linux CI runner there is none, so it reports
 * (hover: none) and (pointer: none): every rule Tailwind wraps in
 * @media (hover: hover), which is every hover style in Frutjam, is off, and a
 * forced :hover changes nothing. Tests then fail on CI and pass on a laptop.
 *
 * So each engine is told it has a mouse, and the tests check that it took
 * (assertDesktopPointer) rather than trusting it: a browser that ignores the
 * setting fails loudly instead of skipping hover checks without a word.
 *
 * launchEngine is the one way a test starts a Playwright browser, and inChrome
 * (scripts/lib/chrome.mjs) the one way without Playwright. A test that starts
 * its own misses the mouse, and the system Chrome: CI installs no Chromium of
 * Playwright's. scripts/harness.test.mjs holds every test to it.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** The system Chrome, on the usual paths or through CHROME_PATH. */
export function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}

/**
 * Chromium: Blink's own input-device settings. Values are ui::HoverType
 * (none 1, hover 2) and ui::PointerType (none 1, coarse 2, fine 4); the
 * "available" ones are bit masks, read by any-hover and any-pointer.
 *
 * And it draws in software, as on a CI runner, which has no graphics card. On
 * a laptop's card Chrome now and then draws the corner of a dashed border a
 * shade apart from one page to the next (9 of 89 drawings of the same page on
 * a busy Intel laptop, none of 131 in software), which the before-and-after
 * screenshots reported as a change.
 */
export const CHROMIUM_ARGS = [
  '--disable-gpu',
  '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4',
];

/** Firefox: pointer capability bits, coarse 1, fine 2, hover 4. */
export const FIREFOX_PREFS = {
  'ui.primaryPointerCapabilities': 6,
  'ui.allPointerCapabilities': 6,
};

/** Page-side: what the engine reports, as a JSON-able object. */
export const POINTER_JS = `({
  hover: matchMedia('(hover: hover)').matches,
  pointer: matchMedia('(pointer: fine)').matches,
  anyHover: matchMedia('(any-hover: hover)').matches,
  anyPointer: matchMedia('(any-pointer: fine)').matches,
})`;

/** Throws unless `media` (from POINTER_JS) is a desktop with a mouse. */
export function assertDesktopPointer(media, engine) {
  const missing = Object.entries(media).filter(([, ok]) => !ok).map(([name]) => name);
  if (missing.length) {
    throw new Error(
      `${engine} does not report a mouse (${missing.join(', ')} false): every @media (hover: hover) rule is off, ` +
      'so hover styles cannot be tested. The settings in scripts/lib/pointer.mjs did not take effect for this browser.'
    );
  }
}

/**
 * Launch a Playwright engine with a mouse. Chromium is the system Chrome where
 * there is one, as in scripts/lib/chrome.mjs.
 *
 * Returns null, and the caller skips, only when the engine is not installed on
 * this machine. On CI (CI=true, as GitHub Actions sets) that is an error, and
 * an engine that is there but does not start is one everywhere, with the
 * browser's own message.
 */
export async function launchEngine(pw, name) {
  const executablePath = name === 'chromium' ? findChrome() : undefined;
  let browser;
  try {
    if (name === 'chromium') browser = await pw.chromium.launch({ ...(executablePath ? { executablePath } : {}), args: CHROMIUM_ARGS });
    else if (name === 'firefox') browser = await pw.firefox.launch({ firefoxUserPrefs: FIREFOX_PREFS });
    else browser = await pw[name].launch();
  } catch (error) {
    const missing = /Executable doesn't exist/.test(error.message);
    if (missing && !process.env.CI) return null;
    throw new Error(`${name} did not start${missing ? ': it is not installed on this CI runner' : ''}: ${error.message}`, { cause: error });
  }
  // Outside the try: a browser without a mouse is a broken run, not a skip.
  const page = await browser.newPage();
  try {
    assertDesktopPointer(await page.evaluate(POINTER_JS), name);
  } catch (error) {
    await browser.close().catch(() => {});
    throw error;
  } finally {
    await page.close().catch(() => {});
  }
  return browser;
}
