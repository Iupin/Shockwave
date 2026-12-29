import { build } from 'esbuild'
import { spawnSync } from 'child_process'
import { readdirSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { fileURLToPath } from 'url'
import { dirname, join, resolve } from 'path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const testDir = join(root, 'tests')
const outdir = join(tmpdir(), 'shockwave-tests')
const names = readdirSync(testDir).filter((name) => name.endsWith('.test.ts'))
const entryPoints = names.map((name) => join(testDir, name))
const bundles = names.map((name) => join(outdir, name.replace(/\.ts$/, '.mjs')))

let status = 1
try {
  rmSync(outdir, { recursive: true, force: true })
  await build({ entryPoints, bundle: true, platform: 'node', format: 'esm', outdir, outExtension: { '.js': '.mjs' } })
  const result = spawnSync(process.execPath, ['--test', ...bundles], { stdio: 'inherit' })
  if (result.error) throw result.error
  status = result.status ?? 1
} finally {
  rmSync(outdir, { recursive: true, force: true })
}
process.exit(status)
