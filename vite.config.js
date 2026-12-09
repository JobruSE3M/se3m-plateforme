import { defineConfig } from 'vite';

// GitHub Pages sert l'app sous /se3m-plateforme/
export default defineConfig({
  base: '/se3m-plateforme/',
  build: { outDir: 'dist', sourcemap: false },
  test: { environment: 'node' },
});
