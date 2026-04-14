import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/ag-grid')) {
            return 'ag-grid';
          }
          if (id.includes('node_modules/ag-charts')) {
            return 'ag-charts';
          }
          if (id.includes('node_modules/papaparse')) {
            return 'papaparse';
          }
        },
      },
    },
  },
})
