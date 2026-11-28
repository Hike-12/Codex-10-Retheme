import { readFile, readdir, writeFile } from 'node:fs/promises'
import { zipSync } from 'fflate'

const root = new URL('../dist-ext/', import.meta.url)
const entries = {}

async function collect(prefix = '') {
  const files = await readdir(new URL(prefix, root), { withFileTypes: true })
  files.sort((left, right) => left.name.localeCompare(right.name, 'en'))
  for (const file of files) {
    const name = prefix + file.name
    if (file.isDirectory()) await collect(name + '/')
    else if (file.isFile()) entries[name] = await readFile(new URL(name, root))
  }
}

await collect()
for (const name of ['manifest.json', 'popup.html', 'serviceWorker.js', 'earlyBoot.js', 'themeInjector.js']) {
  if (!Object.hasOwn(entries, name)) throw new Error(`Extension build is missing ${name}`)
}

const archive = zipSync(entries, { level: 6, mtime: new Date(1980, 0, 1) })
await writeFile(new URL('../dist/chameleon-theme.zip', import.meta.url), archive)
console.log(`Packaged ${Object.keys(entries).length} extension files (${archive.length} bytes).`)
