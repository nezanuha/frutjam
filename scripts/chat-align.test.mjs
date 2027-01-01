/**
 * chat-start sits at the left edge of its row and chat-end at the right one,
 * however wide the row is.
 *
 * chat-end once gave its avatar column the free space, so in a row wider than
 * the message (a chat window, any full-width column) the bubble was pushed
 * away from the edge. In a row that shrinks to its content, as in the docs'
 * previews, the two layouts look the same, so this measures a wide one:
 * the CDN bundle in Chromium, with and without an avatar and a header.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CSS } from './lib/chrome.mjs';
import { launchEngine } from './lib/pointer.mjs';

let pw = null;
try { pw = await import('playwright'); } catch {}

const AVATAR = '<div class="chat-avatar avatar" data-part="avatar"><div style="width: 40px; height: 40px"></div></div>';
const HEADER = '<div class="chat-header"><span data-part="header">You</span></div>';
const FOOTER = '<div class="chat-footer"><span data-part="footer">Seen</span></div>';
const BUBBLE = '<div class="chat-bubble" data-part="bubble">Just now.</div>';
const ROWS = { bubble: BUBBLE, avatar: AVATAR + BUBBLE, full: AVATAR + HEADER + BUBBLE + FOOTER };
const GAP = 12;

test('a message reaches its own edge of a wide row', { skip: !pw && 'playwright is not installed' }, async (t) => {
  const browser = await launchEngine(pw, 'chromium');
  if (!browser) return t.skip('Chrome is not available: set CHROME_PATH');
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const rows = ['start', 'end'].flatMap((side) => Object.entries(ROWS).map(([id, html]) => `<div class="chat chat-${side}" data-row="${side} ${id}">${html}</div>`)).join('');
    await page.setContent(`<!doctype html><style>${readFileSync(CSS, 'utf8')}</style><body style="margin: 0">${rows}`);
    /** Each part's distance from the row's own edge: left for chat-start, right for chat-end. */
    const found = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-row]')].map((row) => {
      const edge = row.getBoundingClientRect();
      return [row.dataset.row, Object.fromEntries([...row.querySelectorAll('[data-part]')].map((part) => {
        const box = part.getBoundingClientRect();
        return [part.dataset.part, Math.round(row.dataset.row.startsWith('start') ? box.left - edge.left : edge.right - box.right)];
      }))];
    })));
    for (const side of ['start', 'end']) {
      assert.deepEqual(found[`${side} bubble`], { bubble: GAP }, `chat-${side}, bubble alone`);
      assert.deepEqual(found[`${side} avatar`], { avatar: 0, bubble: 40 + GAP }, `chat-${side} with an avatar`);
      assert.deepEqual(found[`${side} full`], { avatar: 0, header: 40 + GAP, bubble: 40 + GAP, footer: 40 + GAP }, `chat-${side} with an avatar, header and footer`);
    }
  } finally {
    await browser?.close();
  }
});
