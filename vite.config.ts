import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: true,
  },
  resolve: {
    tsconfigPaths: true,
  },
});
