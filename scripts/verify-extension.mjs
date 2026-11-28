import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { defaultTreeAdapter as tree, parse } from 'parse5'
import { fontFaces, fontPath } from '../src/core/fontRegistry.ts'

const root = new URL('../dist-ext/', import.meta.url)

async function requireFile(path) {
  assert.equal(typeof path, 'string', 'Expected a relative path in the extension manifest.')
  assert.match(path, /^[\w.-]+(?:\/[\w.-]+)*$/)
  assert.ok(path.split('/').every((segment) => segment !== '.' && segment !== '..'))
  const bytes = await readFile(new URL(path, root))
  assert.ok(bytes.length, `Empty extension artifact: ${path}`)
  return bytes
}

const manifest = JSON.parse(await requireFile('manifest.json'))
assert.equal(manifest.manifest_version, 3)
assert.equal(manifest.background.type, 'module')
await requireFile(manifest.background.service_worker)
assert.deepEqual(manifest.content_scripts.map((entry) => entry.run_at),
  ['document_start', 'document_end', 'document_idle'])
for (const entry of manifest.content_scripts) {
  assert.ok(entry.js.length)
  for (const script of entry.js) await requireFile(script)
}

const html = parse((await requireFile(manifest.action.default_popup)).toString('utf8'))
async function verifyPopupAssets(node) {
  if (tree.isElementNode(node)) {
    const tag = tree.getTagName(node)
    const attribute = tag === 'script' ? 'src' : tag === 'link' ? 'href' : null
    const path = tree.getAttrList(node).find((item) => item.name === attribute)?.value
    if (path) await requireFile(path.replace(/^\.\//, ''))
    if (tag === 'script' && path) return
  }
  if ('childNodes' in node) {
    for (const child of tree.getChildNodes(node)) await verifyPopupAssets(child)
  }
}
await verifyPopupAssets(html)

const icons = new Set([...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon)])
for (const icon of icons) {
  const bytes = await requireFile(icon)
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', icon)
}

assert.ok(manifest.web_accessible_resources.some(({ resources, matches }) =>
  resources.includes('fonts/*.woff2') && matches.includes('<all_urls>')))
const expected = fontFaces.flatMap(({ id, weights }) => weights.map((weight) => fontPath(id, weight))).sort()
const shipped = (await readdir(new URL('fonts/', root))).filter((name) => name.endsWith('.woff2'))
  .map((name) => `fonts/${name}`).sort()
assert.deepEqual(shipped, expected)
for (const font of shipped) {
  const bytes = await requireFile(font)
  assert.equal(bytes.toString('ascii', 0, 4), 'wOF2', font)
  assert.equal(bytes.readUInt32BE(8), bytes.length, font)
  assert.ok(bytes.length > 48 && bytes.readUInt16BE(12) > 0 && bytes.readUInt32BE(20) > 0, font)
}

console.log(`Verified MV3 entries, popup assets, ${icons.size} PNG icons, and ${shipped.length} WOFF2 files.`)
