import { chromium } from 'playwright'
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
export async function launch() {
  let executablePath = process.env.HEADLESS_SHELL
  const cache = resolve(homedir(), 'Library/Caches/ms-playwright')
  if (!executablePath && process.platform === 'darwin' && existsSync(cache)) {
    executablePath = readdirSync(cache)
      .filter((s) => /^chromium_headless_shell-/.test(s))
      .sort()
      .reverse()
      .map((s) => resolve(cache, s, 'chrome-headless-shell-mac-' + process.arch, 'chrome-headless-shell'))
      .find((p) => existsSync(p))
  }
  return chromium.launch({ headless: true, executablePath })
}
export const distUrl = pathToFileURL(resolve('dist/index.html')).href
export const url = process.env.LEDGER_PAGE ? pathToFileURL(resolve(process.env.LEDGER_PAGE)).href : distUrl
