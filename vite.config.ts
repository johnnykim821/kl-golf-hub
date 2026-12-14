import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const APP_BUILD_VERSION = new Date().toISOString().replace(/[:.]/g, '-');

function emitVersionJsonPlugin(version: string): Plugin {
  return {
    name: 'kl-emit-version-json',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify(
          {
            version,
            builtAt: new Date().toISOString(),
          },
          null,
          2,
        ),
      });
    },
  };
}

export default defineConfig({
  base: './',
  define: {
    __APP_BUILD_VERSION__: JSON.stringify(APP_BUILD_VERSION),
  },
  plugins: [react(), tailwindcss(), emitVersionJsonPlugin(APP_BUILD_VERSION)],
  build: {
    outDir: 'dist',
    assetsInlineLimit: 4096,
  },
});
