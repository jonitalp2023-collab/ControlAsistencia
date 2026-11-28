import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  plugins: [react()],
  base: "/ControlAsistencia/",
  build: {
    rollupOptions: {
      input: {
        admin: resolve(root, "index.html"),
        fichaje: resolve(root, "fichaje.html")
      }
    }
  }
});