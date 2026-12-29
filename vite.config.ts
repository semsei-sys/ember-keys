import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => ({
  // Tests run from the project folder, the app is built from src/renderer.
  root: mode === 'test' ? '.' : 'src/renderer',
  publicDir: '../../resources',
  build: { outDir: '../../out', emptyOutDir: true },
  server: { port: 5183, strictPort: true },
  plugins: [react()],
}))
