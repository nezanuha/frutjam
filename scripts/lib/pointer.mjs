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
 */

/**
 * Chromium: Blink's own input-device settings. Values are ui::HoverType
 * (none 1, hover 2) and ui::PointerType (none 1, coarse 2, fine 4); the
 * "available" ones are bit masks, read by any-hover and any-pointer.
 */
export const CHROMIUM_ARGS = [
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
 * Launch a Playwright engine with a mouse: null when it is not installed (the
 * caller skips), an error when it starts without one. Chromium is the
 * system Chrome where there is one, as in scripts/lib/chrome.mjs.
 */
export async function launchEngine(pw, name, executablePath) {
  let browser;
  try {
    if (name === 'chromium') browser = await pw.chromium.launch({ ...(executablePath ? { executablePath } : {}), args: CHROMIUM_ARGS });
    else if (name === 'firefox') browser = await pw.firefox.launch({ firefoxUserPrefs: FIREFOX_PREFS });
    else browser = await pw[name].launch();
  } catch {
    return null;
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
