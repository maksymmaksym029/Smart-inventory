import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// W trybie developerskim (npm run dev) żądania /api trafiają do backendu na porcie 4000.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:4000' } },
});
