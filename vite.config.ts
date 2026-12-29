import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  resolve: {
    preserveSymlinks: true,
  },
  build: {
    target: "es2022",
    assetsInlineLimit: 100000,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        entryFileNames: "assets/index.js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: "assets/[name].[ext]",
      },
    },
    chunkSizeWarningLimit: 1400,
  },
  server: {
    host: "127.0.0.1",
    port: 3000,
    strictPort: false,
  },
});
