import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  base: mode === 'library' ? './' : '/',
  plugins: [react()],
  worker: { format: 'es' },
  build: mode === 'library' ? {
    lib: {
      entry: {
        index: resolve(import.meta.dirname, 'src/index.ts'),
        editor: resolve(import.meta.dirname, 'editor-entry.ts'),
        'line-choice': resolve(import.meta.dirname, 'src/InputLineChoice.tsx'),
      },
      formats: ['es'],
      cssFileName: 'style',
    },
    rolldownOptions: {
      external: [
        '@maplibre/maplibre-gl-style-spec',
        'maplibre-gl',
        'react',
        'react/jsx-runtime',
        'zod',
      ],
    },
  } : undefined,
}))
