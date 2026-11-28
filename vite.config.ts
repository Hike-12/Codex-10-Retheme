import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

const files = {
  serviceWorker: 'src/background/serviceWorker.ts',
  earlyBoot: 'src/content/earlyBoot.ts',
  themeInjector: 'src/content/themeInjector.ts',
}

function manifestPlugin(): Plugin {
  return {
    name: 'chameleon-extension-manifest',
    generateBundle() {
      let manifest = readFileSync(new URL('./manifest.json', import.meta.url), 'utf8')
      for (const [name, source] of Object.entries(files)) {
        manifest = manifest.replaceAll(JSON.stringify(source), JSON.stringify(`${name}.js`))
      }
      this.emitFile({ type: 'asset', fileName: 'manifest.json', source: manifest })
    },
  }
}

export default defineConfig(({ mode }) => {
  const entry = Object.keys(files).find((name): name is keyof typeof files => mode === `extension-${name}`)
  if (entry) {
    return {
      publicDir: false,
      build: {
        outDir: 'dist-ext',
        emptyOutDir: false,
        lib: {
          entry: fileURLToPath(new URL(files[entry], import.meta.url)),
          name: `Chameleon_${entry}`,
          formats: [entry === 'serviceWorker' ? 'es' : 'iife'],
          fileName: () => `${entry}.js`,
        },
      },
    }
  }

  const popup = mode === 'extension-popup'
  return {
    base: './',
    plugins: [react(), tailwindcss(), ...(popup ? [manifestPlugin()] : [])],
    build: {
      outDir: popup ? 'dist-ext' : 'dist',
      emptyOutDir: true,
      ...(popup && {
        rollupOptions: { input: fileURLToPath(new URL('./popup.html', import.meta.url)) },
      }),
    },
  }
})
