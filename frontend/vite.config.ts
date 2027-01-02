import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** The app starts from a small file that picks the language. This lets the browser fetch the rest at the same time. */
const preloadStart = (): Plugin => ({
  name: 'preload-start',
  transformIndexHtml: {
    order: 'post',
    handler(_html, { bundle }) {
      // The dev server has no bundle, and nothing to preload.
      if (!bundle) return [];
      const files = Object.values(bundle);
      const start = files.find((file) => file.type === 'chunk' && file.isDynamicEntry && file.name === 'start');
      if (start?.type !== 'chunk') throw new Error('The app itself was not found in the build.');
      const entry = files.find((file) => file.type === 'chunk' && file.isEntry)?.fileName;
      return [start.fileName, ...start.imports].filter((file) => file !== entry).map((file) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${file}` }, injectTo: 'head' as const }));
    },
  },
});

export default defineConfig({
  plugins: [react(), preloadStart()],
  server: { port: 5173 },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test-setup.ts',
  },
});
