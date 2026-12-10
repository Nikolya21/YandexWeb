import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  base: './',
  envDir: '..',
  plugins: [
    react(),
    {
      name: 'redirect-root-to-lending',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url === '/') {
            res.writeHead(302, { Location: '/lending/index.html' });
            res.end();
            return;
          }
          if (req.url === '/lending/app.html') {
            res.writeHead(302, { Location: '/app.html' });
            res.end();
            return;
          }
          next();
        });
      },
    },
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/setupTests.ts',
    exclude: ['**/node_modules/**', '**/dist/**', '**/e2e/**'],
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'lending/index.html'),
        app: resolve(__dirname, 'app.html'),
      },
    },
  },
});

