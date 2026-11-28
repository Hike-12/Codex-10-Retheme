import { cpSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { build, defineConfig } from 'vite'
import type { BuildOptions, Plugin, PreviewServer, ViteDevServer } from 'vite'

const files = {
  serviceWorker: 'src/background/serviceWorker.ts',
  earlyBoot: 'src/content/earlyBoot.ts',
  themeInjector: 'src/content/themeInjector.ts',
  studioBridge: 'src/content/studioBridge.ts',
}

const bridgeBuild = {
  outDir: 'dist',
  emptyOutDir: false,
  lib: {
    entry: fileURLToPath(new URL('./src/sandbox/previewBridge.ts', import.meta.url)),
    name: 'ChameleonPreview',
    formats: ['iife'],
    fileName: () => 'preview-bridge.js',
  },
} satisfies BuildOptions

function websitePreview(): Plugin {
  let developmentBridge: Promise<string> | undefined
  function configure(server: ViteDevServer | PreviewServer) {
    server.middlewares.use(async (request, response, next) => {
      const url = new URL(request.url ?? '/', 'http://localhost')
      if (url.pathname.startsWith('/fonts/')) response.setHeader('Access-Control-Allow-Origin', '*')
      if (url.pathname === '/preview-bridge.js' && 'ws' in server) {
        try {
          developmentBridge ??= build({
            configFile: false, publicDir: false, logLevel: 'silent',
            build: { ...bridgeBuild, write: false },
          }).then((result) => {
            const bundle = Array.isArray(result) ? result[0] : result
            const script = bundle && 'output' in bundle ? bundle.output.find((item) => item.type === 'chunk') : undefined
            if (!script) throw new Error('Preview bridge script is missing.')
            return script.code
          })
          const script = await developmentBridge
          response.setHeader('Content-Type', 'text/javascript; charset=utf-8')
          response.end(script)
        } catch (error) {
          developmentBridge = undefined
          next(error)
        }
        return
      }
      if (url.pathname !== '/api/proxy') return next()
      try {
        const { default: proxy } = await import('./api/proxy')
        const result = await proxy.fetch(new Request(url, { method: request.method ?? 'GET' }))
        response.writeHead(result.status, Object.fromEntries(result.headers))
        response.end(Buffer.from(await result.arrayBuffer()))
      } catch (error) {
        next(error)
      }
    })
  }
  return { name: 'chameleon-website-preview', configureServer: configure, configurePreviewServer: configure }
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
    writeBundle({ dir }) {
      if (!dir) throw new Error('Missing extension output directory.')
      for (const directory of ['fonts', 'icons']) {
        cpSync(new URL(`./public/${directory}/`, import.meta.url), resolve(dir, directory), { recursive: true })
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  if (mode === 'preview-bridge') {
    return { publicDir: false, build: bridgeBuild }
  }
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
    base: popup ? './' : '/',
    ...(popup && { publicDir: false }),
    plugins: [react(), tailwindcss(), ...(popup ? [manifestPlugin()] : [websitePreview()])],
    build: {
      outDir: popup ? 'dist-ext' : 'dist',
      emptyOutDir: true,
      ...(popup && {
        rollupOptions: { input: fileURLToPath(new URL('./popup.html', import.meta.url)) },
      }),
    },
  }
})
