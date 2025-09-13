import tailwindcss from "@tailwindcss/vite";
// @ts-check
import { defineConfig } from 'astro/config';
import netlify from '@astrojs/netlify';
import vue from '@astrojs/vue';
import clerk from '@clerk/astro'
// https://astro.build/config
export default defineConfig({
  adapter: netlify(),
  output:'server',
  vite: {
      plugins: [tailwindcss()],
	},
  integrations: [vue(),clerk()],
});