// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

// https://astro.build/config
export default defineConfig({
  site: 'https://brocco.site',
  integrations: [mdx()],
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' }, // a page is usually there by the time you click
  vite: {
    server: {
      watch: {
        usePolling: true,
        interval: 300,
      },
    },
  },
});
