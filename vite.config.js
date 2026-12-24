import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Own port, so this app never shares an address with the old ai-use-case-tracker project (5173).
  // strictPort: stop with an error when the port is taken, instead of silently using another one.
  server: { port: 5180, strictPort: true },
})
