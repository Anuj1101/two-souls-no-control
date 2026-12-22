import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  plugins: [tailwind()],
  server: {
    proxy: { "/socket.io": { target: "http://localhost:3000", ws: true } },
  },
});
