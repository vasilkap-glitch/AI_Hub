// Checks the translation files. Run: npm run check:i18n
//   (a) every key used with t('...') in src exists in en.js
//   (b) en.js and mk.js have exactly the same keys, and no key is written twice
//   (c) every key in en.js is used
// A key with a variable end, t(`status.${status}`), uses every key that starts with "status.".
// Its values are checked separately: every status in src/lib/statuses.js must have a label.
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import en from '../src/i18n/en.js'
import mk from '../src/i18n/mk.js'
import { STATUSES } from '../src/lib/statuses.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'src')
const problems = []

const enKeys = Object.keys(en)
const mkKeys = Object.keys(mk)
for (const key of enKeys) {
  if (!(key in mk)) problems.push(`mk.js: missing key "${key}"`)
  if (!en[key]) problems.push(`en.js: empty text for "${key}"`)
}
for (const key of mkKeys) if (!(key in en)) problems.push(`mk.js: key "${key}" is not in en.js`)

// JavaScript silently keeps only the last of two equal keys, so look at the file itself.
for (const name of ['en.js', 'mk.js']) {
  const seen = new Set()
  for (const [, key] of readFileSync(join(src, 'i18n', name), 'utf8').matchAll(/^\s*'([^']+)':/gm)) {
    if (seen.has(key)) problems.push(`${name}: key "${key}" is written twice`)
    seen.add(key)
  }
}

for (const status of STATUSES) {
  if (!(`status.${status}` in en)) problems.push(`en.js: no label for the status "${status}"`)
}

const used = new Set()
let calls = 0
const files = readdirSync(src, { recursive: true })
  .map((file) => join(src, file))
  .filter((file) => /\.jsx?$/.test(file) && !file.startsWith(join(src, 'i18n')))

for (const file of files) {
  // Without the lines that are only a comment, so an example in a comment does not count as a use.
  const code = readFileSync(file, 'utf8').replace(/^[ \t]*\/\/.*$/gm, '')
  for (const match of code.matchAll(/\bt\(\s*(?:'([^']*)'|"([^"]*)"|`([^`]*)`|([^\s]))/g)) {
    calls += 1
    const where = `${relative(root, file)}:${code.slice(0, match.index).split('\n').length}`
    const [, single, double, template, other] = match
    const key = single ?? double ?? template
    if (other !== undefined) {
      problems.push(`${where}: t() needs a key written in the code, not a variable`)
    } else if (template?.includes('${')) {
      const prefix = template.slice(0, template.indexOf('${'))
      const group = prefix ? enKeys.filter((k) => k.startsWith(prefix)) : []
      if (group.length === 0) problems.push(`${where}: no key in en.js starts with "${prefix}"`)
      group.forEach((k) => used.add(k))
    } else {
      if (!(key in en)) problems.push(`${where}: key "${key}" is not in en.js`)
      used.add(key)
    }
  }
}
for (const key of enKeys) if (!used.has(key)) problems.push(`en.js: key "${key}" is not used`)

console.log(`Keys in en.js: ${enKeys.length}, in mk.js: ${mkKeys.length} (translated: ${mkKeys.filter((k) => mk[k]).length})`)
console.log(`t() calls: ${calls} in ${files.length} files`)
problems.forEach((problem) => console.error(`FAIL ${problem}`))
console.log(problems.length ? `${problems.length} problem(s)` : 'OK: no missing, unused or duplicate keys')
process.exitCode = problems.length ? 1 : 0
