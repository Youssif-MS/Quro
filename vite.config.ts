import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  // Relative base path ('./') ensures all assets work when deployed to
  // GitHub Pages project repositories (e.g. https://<user>.github.io/<repo>/).
  // Can be overridden via VITE_BASE_PATH (e.g. VITE_BASE_PATH=/my-repo/).
  const base = process.env.VITE_BASE_PATH || './';

  return {
    base,
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      sourcemap: false,
      target: 'es2020',
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'codemirror',
                test: /node_modules[\\/](@codemirror|@lezer|style-mod|w3c-keyname|crelt)/,
              },
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
