import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  base: "./",
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/three/")) return "three";
        },
      },
    },
  },
  plugins: [tailwind()],
  server: {
    proxy: { "/socket.io": { target: "http://localhost:3000", ws: true }, "/api": { target: "http://localhost:3000" } },
  },
});
