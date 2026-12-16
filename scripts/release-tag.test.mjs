import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { compare, distTag } from './release-tag.mjs';

describe('npm dist-tag for a release', () => {
  test('a prerelease goes to next, never latest', () => {
    for (const version of ['4.0.0-beta.1', '4.0.0-rc.2', '4.1.0-alpha.0', '2.6.0-beta.1']) {
      assert.deepEqual(distTag({ tag: `v${version}`, version, latest: '2.5.2' }), { distTag: 'next', prerelease: true, latest: false });
    }
    assert.equal(distTag({ tag: 'v4.0.0-beta.1', version: '4.0.0-beta.1', latest: null }).distTag, 'next');
  });

  test('the newest stable version goes to latest', () => {
    assert.deepEqual(distTag({ tag: 'v4.0.0', version: '4.0.0', latest: '2.5.2' }), { distTag: 'latest', prerelease: false, latest: true });
    assert.equal(distTag({ tag: 'v2.5.3', version: '2.5.3', latest: '2.5.2' }).distTag, 'latest');
    assert.equal(distTag({ tag: 'v1.0.0', version: '1.0.0', latest: null }).distTag, 'latest');
  });

  test('a maintenance release older than latest does not move latest', () => {
    assert.deepEqual(distTag({ tag: 'v2.5.3', version: '2.5.3', latest: '4.0.0' }), { distTag: 'latest-2', prerelease: false, latest: false });
    assert.equal(distTag({ tag: 'v2.10.0', version: '2.10.0', latest: '2.9.0' }).distTag, 'latest');
  });

  test('a tag that does not match package.json stops the release', () => {
    assert.throws(() => distTag({ tag: 'v4.0.0-beta.2', version: '4.0.0-beta.1' }), /does not match/);
    assert.throws(() => distTag({ tag: '4.0.0', version: '4.0.0' }), /does not match/);
    assert.throws(() => distTag({ tag: 'v4.0.0', version: '4.0.0', latest: '4.0.0' }), /already published/);
  });

  test('semver precedence', () => {
    const ordered = ['1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta', '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0', '2.0.0', '2.10.0'];
    for (let i = 1; i < ordered.length; i++) assert.ok(compare(ordered[i - 1], ordered[i]) < 0, `${ordered[i - 1]} < ${ordered[i]}`);
  });

  test('the CLI writes the step outputs the workflow reads', () => {
    const dir = mkdtempSync(join(tmpdir(), 'frutjam-release-'));
    const out = join(dir, 'output');
    const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const r = spawnSync(process.execPath, [fileURLToPath(new URL('./release-tag.mjs', import.meta.url)), '--latest', '2.5.2'],
      { encoding: 'utf8', env: { ...process.env, GITHUB_REF_NAME: `v${version}`, GITHUB_OUTPUT: out } });
    assert.equal(r.status, 0, r.stderr);
    const expected = distTag({ tag: `v${version}`, version, latest: '2.5.2' });
    assert.equal(readFileSync(out, 'utf8'), `dist_tag=${expected.distTag}\nprerelease=${expected.prerelease}\nlatest=${expected.latest}\n`);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('npm version', () => {
  // A postversion that ran `git push origin main --tags` is how 4.0.0 reached
  // npm by mistake (CHANGELOG, 4.0.0-beta.1). Bumping a version stays local.
  test('no version lifecycle script pushes or publishes', () => {
    const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    for (const name of ['preversion', 'version', 'postversion']) {
      if (scripts[name]) assert.doesNotMatch(scripts[name], /\b(git\s+push|npm\s+publish|publish)\b/, name);
    }
  });
});
