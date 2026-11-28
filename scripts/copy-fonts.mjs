import { copyFile, mkdir, readFile } from 'node:fs/promises'

const families = {
  'space-grotesk': [400, 600],
  'plus-jakarta-sans': [400, 600],
  'bricolage-grotesque': [400, 600],
  'instrument-serif': [400],
  'jetbrains-mono': [400, 600],
}

const destination = new URL('../public/fonts/', import.meta.url)
await mkdir(destination, { recursive: true })

for (const [family, weights] of Object.entries(families)) {
  const source = new URL(`../node_modules/@fontsource/${family}/`, import.meta.url)
  await copyFile(new URL('LICENSE', source), new URL(`${family}-OFL.txt`, destination))
  for (const weight of weights) {
    const file = `${family}-latin-${weight}-normal.woff2`
    const input = new URL(`files/${file}`, source)
    const bytes = await readFile(input)
    if (bytes.toString('ascii', 0, 4) !== 'wOF2') throw new Error(`Invalid WOFF2: ${file}`)
    await copyFile(input, new URL(file, destination))
  }
}
