import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    // Fail if 3000 is taken: the next port, 3001, belongs to the API.
    strictPort: true,
    open: true,
  },
})