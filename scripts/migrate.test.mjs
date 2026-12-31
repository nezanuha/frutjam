/**
 * `npx frutjam migrate`, the 2.x → 4.0 codemod (packages/migrate).
 *
 * The fixtures in scripts/fixtures/migrate/input hold one file per type the
 * codemod reads: HTML, Django, Jinja, Blade, JSX, TSX, JS, Vue, Svelte, Astro,
 * CSS, Markdown and MDX, and a prefixed project (`prefix: fj`). Each must
 * become its copy in expected/, with the findings in expected/findings.txt.
 * After a change to the codemod or the map, review the difference and
 * rewrite the expected files with
 *
 *   UPDATE_FIXTURES=1 node --test scripts/migrate.test.mjs
 *
 * The CLI tests run it on throwaway projects: dry run, check, write, a second
 * run, the version gate (a 4.x project keeps the names 4.0 reuses), version
 * detection from every lockfile, prefix detection and the options. The last
 * test fails while the tables scripts/docs-from-map.mjs writes into the
 * migration guide and the shapes page are older than the map.
 */
import { execFileSync } from "node:child_process"
import { test } from "node:test"
import assert from "node:assert/strict"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, relative, sep } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const FIXTURES = join(ROOT, "scripts", "fixtures", "migrate")
const INPUT = join(FIXTURES, "input")
const EXPECTED = join(FIXTURES, "expected")
const UPDATE = process.env.UPDATE_FIXTURES === "1"

const load = (file) => import(pathToFileURL(join(ROOT, "packages", "migrate", file)).href)
const { migrateText } = await load("index.js")
const { buildRules } = await load("rules.js")
const { expandMap } = await load("map.js")
const { main } = await load("cli.js")
const { detectPrefix, detectVersion } = await load("project.js")

const posix = (p) => p.split(sep).join("/")
const walk = (dir) =>
  readdirSync(dir)
    .filter((name) => name !== ".gitattributes")
    .sort()
    .flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]))
const read = (path) => readFileSync(path, "utf8")
const fixtures = walk(INPUT).map((path) => ({ path, rel: posix(relative(INPUT, path)) }))
const rulesFor = (rel) => buildRules({ from2x: true, prefix: rel.startsWith("prefixed/") ? "fj" : "" })

const findingLine = (rel, x) =>
  `${rel}:${x.line}:${x.column}  ${x.action}${x.check ? " (check)" : ""}  ${x.old}${x.new ? ` → ${x.new}` : ""}  ${x.message}`

test("every file type migrates as its fixture expects", () => {
  const findings = []
  for (const { path, rel } of fixtures) {
    const src = read(path)
    const result = migrateText(src, path, rulesFor(rel))
    assert.ok(result.changes.length, `${rel}: the fixture changes nothing`)
    const internal = result.findings.filter((x) => x.action === "internal")
    assert.deepEqual(internal, [], `${rel}: two edits overlapped`)
    findings.push(...result.findings.map((x) => findingLine(rel, x)))
    const target = join(EXPECTED, rel)
    if (UPDATE) {
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, result.output)
    } else {
      assert.equal(result.output, read(target), `${rel} differs from expected/${rel}`)
    }
  }
  const text = findings.join("\n") + "\n"
  if (UPDATE) writeFileSync(join(EXPECTED, "findings.txt"), text)
  else assert.equal(text, read(join(EXPECTED, "findings.txt")))
})

test("a second pass over migrated files changes nothing", () => {
  for (const { rel } of fixtures) {
    const path = join(EXPECTED, rel)
    const again = migrateText(read(path), path, rulesFor(rel))
    assert.deepEqual(again.changes.map((c) => `${c.line}:${c.column} ${c.from} → ${c.to}`), [], rel)
  }
})

test("prose-frutjam: the typography plugin's classes beside it follow it, and plain prose stays", () => {
  const cases = [
    ["prose prose-frutjam", "max-w-prose rich-text"],
    ["prose-frutjam prose", "rich-text max-w-prose"],
    ["prose prose-frutjam max-w-none", "rich-text max-w-none"],
    ["prose prose-zinc prose-base prose-frutjam", "max-w-prose rich-text"],
    ["prose prose-zinc max-w-3xl prose-frutjam", "max-w-3xl rich-text"],
    ["prose prose-frutjam prose-sm md:prose-lg", "max-w-prose rich-text rich-text-sm md:rich-text-lg"],
    ["prose prose-frutjam prose-xl dark:prose-invert prose-a:underline", "max-w-prose rich-text prose-xl dark:prose-invert prose-a:underline", "prose-xl", "dark:prose-invert", "prose-a:underline"],
    ["prose prose-zinc prose-lg prose-invert prose-a:underline", "prose prose-zinc prose-lg prose-invert prose-a:underline"],
  ]
  for (const [before, after, ...flagged] of cases) {
    const r = migrateText(`<article class="${before}"></article>`, "a.html", buildRules({ from2x: true }))
    assert.equal(r.output, `<article class="${after}"></article>`)
    assert.deepEqual(r.findings.map((f) => f.old), flagged, before)
  }
  const prefixed = migrateText('<article class="prose fj-prose-frutjam prose-lg"></article><div class="prose prose-frutjam"></div>', "a.html", buildRules({ from2x: true, prefix: "fj" }))
  assert.equal(prefixed.output, '<article class="max-w-prose fj-rich-text fj-rich-text-lg"></article><div class="prose prose-frutjam"></div>')
})

test("CRLF files keep their line endings", () => {
  for (const { path, rel } of fixtures) {
    const crlf = (text) => text.replace(/\r?\n/g, "\r\n")
    const result = migrateText(crlf(read(path)), path, rulesFor(rel))
    assert.equal(result.output, crlf(read(join(EXPECTED, rel))), rel)
  }
})

test("no rename produces a name the map renames again", () => {
  const entries = expandMap()
  const olds = new Set(entries.map((e) => e.old))
  const chained = entries.filter((e) => e.new && e.new.split(/\s+/).some((n) => n !== e.old && olds.has(n)))
  assert.deepEqual(chained.map((e) => `${e.old} → ${e.new}`), [])
})

// ── the CLI on throwaway projects ─────────────────────────────────────────

const projects = []
function project(files) {
  const dir = mkdtempSync(join(tmpdir(), "frutjam-migrate-"))
  projects.push(dir)
  mkdirSync(join(dir, ".git"))
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}
test.after(() => {
  for (const dir of projects) rmSync(dir, { recursive: true, force: true })
})

const lockfile = (version) => JSON.stringify({ name: "app", lockfileVersion: 3, packages: { "": {}, "node_modules/frutjam": { version } } })
const app = (version) => ({ "package.json": JSON.stringify({ name: "app", dependencies: { frutjam: `^${version}` } }), "package-lock.json": lockfile(version) })

function run(cwd, ...args) {
  const out = []
  const err = []
  const code = main(["migrate", ...args], { cwd, stdout: (s) => out.push(s), stderr: (s) => err.push(s) })
  return { code, out: out.join("\n"), err: err.join("\n") }
}

// The unprefixed fixtures, as a project's files.
const plain = fixtures.filter((f) => !f.rel.startsWith("prefixed/"))
const sources = (dir) => Object.fromEntries(plain.map((f) => [f.rel, read(join(dir, f.rel))]))

test("a 2.x project: dry run, check, write, then a second run", () => {
  const before = Object.fromEntries(plain.map((f) => [f.rel, read(f.path)]))
  const dir = project({ ...app("2.5.1"), ...before })

  const dry = run(dir, "--dry-run")
  assert.equal(dry.code, 0, dry.err)
  assert.match(dry.out, /from: {3}2\.x \(frutjam 2\.5\.1 in package-lock\.json\)/)
  assert.match(dry.out, /^--- a\/page\.html\n\+\+\+ b\/page\.html$/m)
  assert.match(dry.out, /^-<body class="surface-1 text-on-base-muted">\n\+<body class="surface-soft text-muted">$/m)
  assert.match(dry.out, /Would change 14 files/)
  assert.deepEqual(sources(dir), before, "--dry-run wrote a file")

  const check = run(dir, "--check")
  assert.equal(check.code, 1)
  assert.match(check.out, /^ {2}page\.html:9:14 {2}surface-1 → surface-soft$/m)
  assert.match(check.out, /^ {2}page\.html:34:23 {2}input-outline \(removed in 4\.0\)$/m)
  assert.match(check.out, /^ {2}page\.html:17:21 {2}add rating-warning$/m)
  assert.match(check.out, /^ {2}page\.html:30:23 {2}para-2xl: para-2xl is removed\./m)
  assert.deepEqual(sources(dir), before, "--check wrote a file")

  const write = run(dir)
  assert.equal(write.code, 0, write.err)
  assert.match(write.out, /Changed 14 files/)
  assert.match(write.out, /Left as they are, for you to change/)
  assert.match(write.out, /Left as they are, worth a look/)
  assert.match(write.out, /in prose .* --verbose lists them/)
  assert.doesNotMatch(write.out, /Skipped edits/)
  for (const f of plain) assert.equal(read(join(dir, f.rel)), read(join(EXPECTED, f.rel)), f.rel)

  // Only the hand edits are left: --check still fails, on those alone.
  const after = run(dir, "--check")
  assert.equal(after.code, 1)
  assert.match(after.out, /npx frutjam migrate rewrites 0 of them/)

  const migrated = sources(dir)
  const second = run(dir)
  assert.equal(second.code, 0)
  assert.match(second.out, /Changed 0 files \(0 renames\)/)
  assert.deepEqual(sources(dir), migrated)

  const verbose = run(dir, "--dry-run", "--verbose")
  assert.match(verbose.out, /Notes \(\d+\):\n {2}Mentioned in prose/)
})

// 4.0 code that uses the names 4.0 took back or gave a new meaning.
const V3_PAGE = `<p class="text-base">1rem body text</p>
<div class="bg-neutral-100 text-neutral-900">Tailwind's neutral</div>
<img class="mask-circle" src="a.png" alt="">
<div class="alert alert-rounded">Soft corners</div>
<span class="badge badge-rounded">Soft corners</span>
<button class="btn btn-rounded">12px corners</button>
`

test("an already migrated project on 4.x: a second run changes nothing", () => {
  const migrated = Object.fromEntries(plain.map((f) => [f.rel, read(join(EXPECTED, f.rel))]))
  const dir = project({ ...app("4.0.0"), ...migrated, "v3.html": V3_PAGE })

  const second = run(dir)
  assert.equal(second.code, 0, second.err)
  assert.match(second.out, /from: {3}4\.x \(frutjam 4\.0\.0 in package-lock\.json\)/)
  assert.match(second.out, /Skipped: text-base; neutral-steps \(bg-neutral-50, bg-neutral-100 … \d+ names\); mask-circle; shapes \(alert-rounded, badge-rounded, btn-rounded\)\./)
  assert.match(second.out, /this project is on 4\.x, so rewriting them could change 4\.0 code/)
  assert.match(second.out, /Changed 0 files/)
  assert.doesNotMatch(second.out, /may not have been migrated/)
  assert.equal(read(join(dir, "v3.html")), V3_PAGE)
  assert.deepEqual(sources(dir), Object.fromEntries(plain.map((f) => [f.rel, migrated[f.rel]])))

  // The same names are rewritten when the project says it comes from 2.x.
  const from2 = run(dir, "--dry-run", "--from", "2", "v3.html")
  assert.match(from2.out, /from: {3}2\.x \(--from 2\)/)
  assert.match(from2.out, /\+<div class="bg-base-100 text-base-900">/)
  assert.match(from2.out, /\+<div class="alert alert-pill">/)
})

test("a 4.x project that was never migrated: the other families run, and it says so", () => {
  const dir = project({ ...app("4.0.0"), "page.html": `<div class="surface-1 alert alert-rounded">Hi</div>\n` })
  const r = run(dir)
  assert.equal(read(join(dir, "page.html")), `<div class="surface-soft alert alert-rounded">Hi</div>\n`)
  assert.match(r.out, /may not have been migrated yet\. If so, run again with --from 2/)
  const check = run(dir, "--check")
  assert.equal(check.code, 0)
})

test("--from 4 and an unknown version skip the reused names too", () => {
  const unknown = project({ "package.json": JSON.stringify({ name: "app" }), "v3.html": V3_PAGE })
  const r = run(unknown)
  assert.match(r.out, /no frutjam version found in a lockfile or package\.json/)
  assert.match(r.out, /the version is unknown, so rewriting them could change 4\.0 code/)
  assert.equal(read(join(unknown, "v3.html")), V3_PAGE)

  const pinned = project({ ...app("2.5.1"), "v3.html": V3_PAGE })
  const from4 = run(pinned, "--from", "4")
  assert.match(from4.out, /--from 4 says the project is on 4\.x/)
  assert.equal(read(join(pinned, "v3.html")), V3_PAGE)
})

// frutjam 3.0.0 on npm is 2.x code, published by mistake (CHANGELOG, 4.0.0-beta.1).
test("a project on frutjam 3.0.0 is a 2.x project: the reused names are rewritten", () => {
  const dir = project({ ...app("3.0.0"), "page.html": `<div class="surface-1 alert alert-rounded">Hi</div>\n` })
  const r = run(dir)
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /from: {3}2\.x \(frutjam 3\.0\.0 in package-lock\.json, which is 2\.x code: 3\.0\.0 was published by mistake\)/)
  assert.doesNotMatch(r.out, /Skipped:/)
  assert.equal(read(join(dir, "page.html")), `<div class="surface-soft alert alert-pill">Hi</div>\n`)

  // A package.json range that names 3 is the same release.
  const range = project({ "package.json": JSON.stringify({ name: "app", dependencies: { frutjam: "^3.0.0" } }), "page.html": `<div class="alert alert-rounded">Hi</div>\n` })
  run(range)
  assert.equal(read(join(range, "page.html")), `<div class="alert alert-pill">Hi</div>\n`)

  // --from 3 is refused rather than guessed at.
  const from3 = run(dir, "--from", "3")
  assert.equal(from3.code, 2)
  assert.match(from3.err, /--from takes 2 or 4, not 3: frutjam 3\.0\.0 was 2\.x code published by mistake/)
})

test("the version comes from the lockfile, node_modules or package.json", () => {
  const cases = [
    ["package-lock.json", { "package-lock.json": lockfile("2.5.1") }, "2.5.1"],
    ["package-lock.json (v1)", { "package-lock.json": JSON.stringify({ lockfileVersion: 1, dependencies: { frutjam: { version: "2.4.0" } } }) }, "2.4.0"],
    ["npm-shrinkwrap.json", { "npm-shrinkwrap.json": lockfile("3.0.0") }, "3.0.0"],
    ["pnpm-lock.yaml", { "pnpm-lock.yaml": "lockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    dependencies:\n      frutjam:\n        specifier: ^2.5.0\n        version: 2.5.1\n      tailwindcss:\n        specifier: ^4.1.0\n        version: 4.1.0\n" }, "2.5.1"],
    ["pnpm-lock.yaml (packages)", { "pnpm-lock.yaml": "lockfileVersion: '6.0'\n\npackages:\n\n  /frutjam@2.3.0:\n    resolution: {integrity: sha512-x}\n" }, "2.3.0"],
    ["yarn.lock (v1)", { "yarn.lock": '# yarn lockfile v1\n\n\nfrutjam@^2.5.0:\n  version "2.5.1"\n  resolved "https://registry.yarnpkg.com/frutjam/-/frutjam-2.5.1.tgz"\n' }, "2.5.1"],
    ["yarn.lock (berry)", { "yarn.lock": '__metadata:\n  version: 8\n\n"frutjam@npm:^3.0.0":\n  version: 3.0.0\n  resolution: "frutjam@npm:3.0.0"\n' }, "3.0.0"],
    ["bun.lock", { "bun.lock": '{\n  "lockfileVersion": 1,\n  "packages": {\n    "frutjam": ["frutjam@2.5.1", "", {}, "sha512-x"],\n  }\n}\n' }, "2.5.1"],
    ["node_modules", { "node_modules/frutjam/package.json": JSON.stringify({ name: "frutjam", version: "2.2.0" }) }, "2.2.0"],
    ["package.json", { "package.json": JSON.stringify({ devDependencies: { frutjam: "~2.1.0" } }) }, "~2.1.0"],
  ]
  for (const [name, files, version] of cases) {
    const found = detectVersion(project(files))
    assert.equal(found.version, version, name)
    assert.equal(found.major, Number(version.replace(/^\D+/, "")[0]), name)
  }

  // A workspace: the lockfile sits above the package, and the walk stops at .git.
  const mono = project({ "package-lock.json": lockfile("2.5.1"), "packages/web/package.json": JSON.stringify({ name: "web" }) })
  assert.equal(detectVersion(join(mono, "packages", "web")).version, "2.5.1")
  assert.equal(detectVersion(join(mono, "packages", "web")).source, join("..", "..", "package-lock.json"))
  assert.equal(detectVersion(project({ "package.json": JSON.stringify({ dependencies: { frutjam: "latest" } }) })).major, null)
  assert.equal(detectVersion(project({})).version, null)
})

test("the prefix is read from the stylesheet, and --prefix overrides it", () => {
  const prefixed = fixtures.filter((f) => f.rel.startsWith("prefixed/"))
  const dir = project({ ...app("2.5.1"), ...Object.fromEntries(prefixed.map((f) => [f.rel, read(f.path)])) })
  const r = run(dir)
  assert.match(r.out, /prefix: fj- \(prefixed[\\/]app\.css\)/)
  for (const f of prefixed) assert.equal(read(join(dir, f.rel)), read(join(EXPECTED, f.rel)), f.rel)

  const plainDir = project({ ...app("2.5.1"), "a.html": `<div class="fj-surface-1 surface-1"></div>\n` })
  assert.match(run(plainDir, "--dry-run", "--prefix", "fj").out, /\+<div class="fj-surface-soft surface-1"><\/div>/)

  const two = project({ ...app("2.5.1"), "a.css": '@plugin "frutjam" { prefix: fj; }\n', "b.css": '@plugin "frutjam" { prefix: ui; }\n' })
  const clash = run(two)
  assert.equal(clash.code, 2)
  assert.match(clash.err, /different prefixes .* pass --prefix/)
  assert.equal(run(two, "--dry-run", "--no-prefix").code, 0)
})

test("the version and the prefix come from the paths read, then from the whole project", () => {
  // A monorepo: the site sets no prefix and is on 4.x; a demo beside it sets fj.
  const mono = project({
    ...app("2.5.1"),
    "apps/site/package.json": JSON.stringify({ name: "site", dependencies: { frutjam: "^4.0.0" } }),
    "apps/site/src/app.css": '@import "tailwindcss";\n@plugin "frutjam";\n',
    "apps/site/page.html": '<div class="surface-1"></div>\n',
    "demo/app.css": '@plugin "frutjam" { prefix: fj; }\n',
  })
  const site = run(mono, "--check", "apps/site")
  assert.match(site.out, /from: {3}4\.x \(frutjam \^4\.0\.0 in apps[\\/]site[\\/]package\.json\)/)
  assert.match(site.out, /prefix: none \(apps[\\/]site[\\/]src[\\/]app\.css\)/)
  assert.match(site.out, /page\.html:1:13 {2}surface-1 → surface-soft/)

  // Over the whole monorepo the two disagree, and the error names both.
  const all = run(mono, "--check")
  assert.equal(all.code, 2)
  assert.match(all.err, /different prefixes \(none in apps[\\/]site[\\/]src[\\/]app\.css, fj in demo[\\/]app\.css\); pass --prefix or --no-prefix, or the path of one project/)

  // A path that holds no stylesheet: the project's own are read.
  const pages = project({ ...app("2.5.1"), "styles/app.css": '@plugin "frutjam" { prefix: fj; }\n', "pages/a.html": '<div class="fj-surface-1"></div>\n' })
  const r = run(pages, "--dry-run", "pages")
  assert.match(r.out, /prefix: fj- \(styles[\\/]app\.css\)/)
  assert.match(r.out, /\+<div class="fj-surface-soft"><\/div>/)

  // A plugin without options, and an UnoCSS preset without options, set no prefix.
  assert.deepEqual(detectPrefix(project({ "a.css": '@plugin "frutjam";\n' })), [{ prefix: "", source: "a.css" }])
  assert.deepEqual(detectPrefix(project({ "uno.config.ts": "export default { presets: [presetFrutjam()] }\n" })), [{ prefix: "", source: "uno.config.ts" }])
  assert.deepEqual(detectPrefix(project({ "uno.config.ts": "presetFrutjam({ prefix: 'ui' })\n" })), [{ prefix: "ui", source: "uno.config.ts" }])
})

test("--skip, --ignore, paths and usage errors", () => {
  const files = { ...app("2.5.1"), "a.html": `<i class="rate surface-1"></i>\n`, "legacy/b.html": `<i class="surface-1"></i>\n` }
  const dir = project(files)

  const skipped = run(dir, "--dry-run", "--skip", "rating,shapes", "--skip", "mask-shape")
  assert.match(skipped.out, /Skipped by --skip: rating, shapes, mask-shape\./)
  assert.match(skipped.out, /\+<i class="rate surface-soft"><\/i>/)

  const ignored = run(dir, "--dry-run", "--ignore", "legacy/**")
  assert.doesNotMatch(ignored.out, /legacy\/b\.html/)
  assert.match(ignored.out, /Would change 1 file /)

  const one = run(dir, "--check", "legacy")
  assert.match(one.out, /legacy\/b\.html:1:11 {2}surface-1 → surface-soft/)
  assert.doesNotMatch(one.out, /a\.html/)

  for (const [args, message] of [
    [["--skip", "nope"], /unknown family nope/],
    [["--from", "5"], /--from takes 2 or 4/],
    [["--frm", "2"], /unknown option --frm/],
    [["--from"], /--from needs a value/],
    [["missing"], /no such file or directory: missing/],
  ]) {
    const r = run(dir, ...args)
    assert.equal(r.code, 2, args.join(" "))
    assert.match(r.err, message)
    assert.match(r.err, /Usage: npx frutjam migrate/)
  }
  assert.deepEqual(Object.fromEntries(["a.html", "legacy/b.html"].map((f) => [f, read(join(dir, f))])), { "a.html": files["a.html"], "legacy/b.html": files["legacy/b.html"] })

  const families = run(dir, "--families")
  assert.equal(families.code, 0)
  assert.match(families.out, /^rating\s+\S/m)
  assert.match(run(dir, "--help").out, /--check\s+list the 2\.x names left/)
})

test("files git ignores are skipped, unless named", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "frutjam-migrate-"))
  projects.push(dir)
  try {
    execFileSync("git", ["init", "-q"], { cwd: dir, stdio: "ignore" })
  } catch {
    return t.skip("git is not installed")
  }
  writeFileSync(join(dir, ".gitignore"), "generated/\n")
  writeFileSync(join(dir, "a.html"), `<i class="surface-1"></i>\n`)
  mkdirSync(join(dir, "generated"))
  writeFileSync(join(dir, "generated", "b.html"), `<i class="surface-1"></i>\n`)
  const all = run(dir, "--check", "--from", "2")
  assert.match(all.out, /^ {2}a\.html:1:11 /m)
  assert.doesNotMatch(all.out, /generated/)
  assert.match(run(dir, "--check", "--from", "2", "generated/b.html").out, /^ {2}generated\/b\.html:1:11 /m)
})

test("the package exposes the codemod as the frutjam bin", () => {
  const pkg = JSON.parse(read(join(ROOT, "package.json")))
  assert.equal(pkg.bin?.frutjam, "packages/migrate/cli.js")
  assert.ok(pkg.files.includes("packages/"))
  assert.match(read(join(ROOT, "packages", "migrate", "cli.js")), /^#!\/usr\/bin\/env node\n/)
})

test("the migration guide and the shapes page match rename-map.json", async () => {
  const { PAGES, regions, fill } = await import(pathToFileURL(join(ROOT, "scripts", "docs-from-map.mjs")).href)
  for (const [page, parts] of Object.entries(regions())) {
    const text = read(PAGES[page]).replace(/\r\n/g, "\n")
    assert.ok(fill(text, parts, page) === text, `${page}: the generated tables are stale; run node scripts/docs-from-map.mjs`)
  }
})
