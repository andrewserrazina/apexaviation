import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The ACS Explorer imports parsed FAA publications from ../content (APEX-ACS-002).
  server: { fs: { allow: ['.', '../content'] } },
  test: {
    environment: 'jsdom',
    globals: false,
  },
})
