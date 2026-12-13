import { defineConfig } from 'vite';
export default defineConfig(({ mode }) => {
  const entry = mode === 'portal-parity' ? '/src/entry.ts' : mode === 'portal-guest' ? '/src/guest.ts' : undefined;
  const clean = mode === 'portal-guest' || process.env.VITE_STAGING_FICTION === '1';
  return {
    resolve: clean ? { alias: [{ find: './legacyFixture', replacement: new URL('../../packages/core/src/stagingNoLegacy.ts', import.meta.url).pathname }] } : undefined,
    plugins: entry ? [{ name: 'portal-entry', transformIndexHtml: { order: 'pre', handler: html => html.replace('/src/main.ts', entry) } }] : [],
  };
});
