// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

// https://astro.build/config
export default defineConfig({
  site: 'https://brocco.site',
  integrations: [mdx()],
  prefetch: { prefetchAll: true, defaultStrategy: 'viewport' }, // the pages you can click are usually there before you do
  vite: {
    server: {
      watch: {
        usePolling: true,
        interval: 300,
      },
    },
  },
});
