import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { brotliCompressSync, constants } from 'node:zlib'

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'precompress-assets',
    apply: 'build',
    generateBundle(_, bundle) {
      for (const [fileName, asset] of Object.entries(bundle)) {
        if (!/\.(js|css)$/.test(fileName)) continue
        const source = asset.type === 'chunk' ? asset.code : asset.source
        this.emitFile({
          type: 'asset', fileName: fileName + '.br',
          source: brotliCompressSync(source, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }),
        })
      }
    },
  }],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
})
