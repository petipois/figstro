// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import netlify from "@astrojs/netlify";
import vue from "@astrojs/vue";
import clerk from "@clerk/astro";

// https://astro.build/config
export default defineConfig({
  site: "https://figstro.petipois.com",
  adapter: netlify(),
  output: "server",
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [
    vue(),
    clerk({
      signInUrl: "/login",
      signUpUrl: "/register",
      signInFallbackRedirectUrl: "/converter",
      signUpFallbackRedirectUrl: "/converter",
    }),
  ],
});
