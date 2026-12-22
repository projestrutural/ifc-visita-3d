import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
// base "./" lets the same build run at https://<user>.github.io/<repo>/
export default defineConfig({ base: "./", assetsInclude: ["**/*.bin"], plugins: [react()], resolve: { alias: { "@app": path.resolve(__dirname, "src") } }, worker: { format: "es" }, build: { target: "es2022", modulePreload: false, cssCodeSplit: false, rollupOptions: { output: { inlineDynamicImports: true } }, chunkSizeWarningLimit: 9000 } });
