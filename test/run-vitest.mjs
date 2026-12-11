/*
 * Start Vitest from the canonical spelling of this folder.
 *
 * On Windows a working directory can be spelled d:\… as well as D:\… (VS Code
 * and some shells hand out the lowercase one). Vitest is then loaded from
 * file:///d:/…, but inside the worker it normalizes module ids with pathe,
 * which uppercases the drive letter, and imports its own entry for the test
 * file as file:///D:/…/vitest/dist/index.js. Node keys ES modules by URL, so
 * the worker ends up with two copies of Vitest; the test file's describe /
 * beforeAll come from the copy whose runner was never started, and the run
 * dies with "Vitest failed to find the current suite". It looked like a flake
 * after `npm run build` only because it depends on which shell started npm.
 *
 * realpathSync.native returns the path as the file system spells it, with
 * the drive letter uppercase, which is what pathe produces, so every import
 * agrees on one URL.
 */
import { realpathSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { join } from "node:path"

const here = realpathSync.native(fileURLToPath(new URL(".", import.meta.url)))
const cli = join(here, "node_modules", "vitest", "vitest.mjs")
const { status, error } = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { cwd: here, stdio: "inherit" })
if (error) throw error
process.exit(status ?? 1)
