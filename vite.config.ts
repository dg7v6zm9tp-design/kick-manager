/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? listFiles(full) : [full]
  })
}

/**
 * Erzeugt beim Build den Service Worker mit der Liste aller App-Dateien
 * (gebündelte Dateien + Inhalte aus public/), damit die PWA offline läuft.
 */
function serviceWorker(): Plugin {
  return {
    name: 'kick-manager-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const publicDir = join(__dirname, 'public')
      const publicFiles = listFiles(publicDir).map((f) => relative(publicDir, f).split('\\').join('/'))
      const files = ['./', './index.html', ...Object.keys(bundle).filter((f) => f !== 'index.html').map((f) => `./${f}`), ...publicFiles.map((f) => `./${f}`)]
      const unique = [...new Set(files)].sort()
      const hash = createHash('sha256').update(unique.join('|')).digest('hex').slice(0, 10)
      const template = readFileSync(join(__dirname, 'pwa/sw-template.js'), 'utf8')
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template.replace('__CACHE__', `kick-manager-${hash}`).replace('__FILES__', JSON.stringify(unique, null, 2)),
      })
    },
  }
}

// base './' damit der Build auch in Unterordnern und als statische Datei läuft
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker()],
  build: {
    rollupOptions: {
      output: {
        // React und Zustand ändern sich selten: eigenes Paket, das im Cache bleibt
        manualChunks: { vendor: ['react', 'react-dom', 'zustand'] },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Simulationstests rechnen ganze Saisons; auf langsamen CI-Rechnern mehr Zeit lassen
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
})
