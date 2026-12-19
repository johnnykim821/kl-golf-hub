import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Deterministic content hash of the bundled application (`src/`, `index.html`, `package.json`).
 * Static JSON files in `public/data/` (such as 1-minute live tournament scores) are fetched
 * dynamically at runtime and intentionally excluded so data-only deploys never trigger a
 * disruptive full-page reload on visitors' browsers.
 */
function computeAppContentHash(): string {
  const hash = createHash('sha256');
  const root = resolve(__dirname);

  const hashFile = (absPath: string, relLabel: string) => {
    try {
      hash.update(relLabel);
      hash.update('\0');
      hash.update(readFileSync(absPath));
      hash.update('\0');
    } catch {
      // ignore missing optional files
    }
  };

  const walkDir = (absDir: string, relPrefix: string) => {
    const entries = readdirSync(absDir).sort();
    for (const name of entries) {
      if (name.startsWith('.') || name === 'node_modules') continue;
      const absPath = join(absDir, name);
      const relPath = `${relPrefix}/${name}`;
      const st = statSync(absPath);
      if (st.isDirectory()) {
        walkDir(absPath, relPath);
      } else if (st.isFile()) {
        hashFile(absPath, relPath);
      }
    }
  };

  hashFile(join(root, 'index.html'), 'index.html');
  hashFile(join(root, 'package.json'), 'package.json');
  walkDir(join(root, 'src'), 'src');

  return hash.digest('hex').slice(0, 16);
}

const APP_BUILD_VERSION = computeAppContentHash();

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
