import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev-Proxy: Socket.io (unter /api/socket.io) + REST ans NestJS-Backend (Port 3000)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api/socket.io': { target: 'http://localhost:3000', ws: true },
      '/api': { target: 'http://localhost:3000' },
    },
  },
});
