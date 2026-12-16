/**
 * Which npm dist-tag a release goes to, for .github/workflows/release.yml.
 *
 *   v4.0.0-beta.1   prerelease        → next      (GitHub release marked prerelease)
 *   v4.0.0          newest stable     → latest
 *   v2.5.3          older than latest → latest-2  (a maintenance release never moves latest back)
 *
 * The tag must name the version in package.json. Run in CI with GITHUB_REF_NAME
 * set; it writes dist_tag, prerelease and latest to $GITHUB_OUTPUT. Run by hand
 * to see what a tag would do:
 *
 *   GITHUB_REF_NAME=v4.0.0-beta.1 node scripts/release-tag.mjs
 *   node scripts/release-tag.mjs v4.0.0-beta.1 --latest 2.5.2
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

function parse(version) {
  const m = SEMVER.exec(version);
  if (!m) throw new Error(`not a semver version: ${version}`);
  return { core: m.slice(1, 4).map(Number), pre: m[4] ? m[4].split('.') : [] };
}

/** Semver precedence: negative when a < b. */
export function compare(a, b) {
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i] - y.core[i];
  if (!x.pre.length || !y.pre.length) return y.pre.length - x.pre.length;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    if (p === q) continue;
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    if (pn && qn) return Number(p) - Number(q);
    if (pn !== qn) return pn ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

/**
 * @param {{ tag: string, version: string, latest?: string | null }} release
 *   tag: the git tag (v1.2.3); version: package.json; latest: the version npm's
 *   latest points at now, or null for a package never published.
 */
export function distTag({ tag, version, latest = null }) {
  if (tag !== `v${version}`) throw new Error(`tag ${tag} does not match package.json version ${version}`);
  const { core, pre } = parse(version);
  if (pre.length) return { distTag: 'next', prerelease: true, latest: false };
  if (latest && compare(version, latest) <= 0) {
    if (compare(version, latest) === 0) throw new Error(`${version} is already published as latest`);
    return { distTag: `latest-${core[0]}`, prerelease: false, latest: false };
  }
  return { distTag: 'latest', prerelease: false, latest: true };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = args.indexOf('--latest');
  const tag = (flag === 0 ? null : args[0]) ?? process.env.GITHUB_REF_NAME;
  if (!tag) throw new Error('give the tag (v1.2.3) as an argument or in GITHUB_REF_NAME');
  const { name, version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  // Ask the registry when not told: a failed lookup stops the release rather
  // than guess which version latest is.
  const latest = flag >= 0 ? args[flag + 1]
    : execFileSync('npm', ['view', name, 'dist-tags.latest'], { encoding: 'utf8', shell: process.platform === 'win32' }).trim() || null;
  const result = distTag({ tag, version, latest });
  console.log(`${name}@${version} → npm dist-tag "${result.distTag}" (latest is ${latest ?? 'unpublished'})${result.prerelease ? ', GitHub prerelease' : ''}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `dist_tag=${result.distTag}\nprerelease=${result.prerelease}\nlatest=${result.latest}\n`);
  }
}
