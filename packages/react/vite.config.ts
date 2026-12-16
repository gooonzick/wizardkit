import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";
import { withRelativeExtensions } from "../../scripts/dts-extensions.mjs";

export default defineConfig({
	plugins: [
		react(),
		dts({
			include: ["src"],
			exclude: ["tests"],
			tsconfigPath: "./tsconfig.build.json",
			beforeWriteFile: withRelativeExtensions(import.meta.dirname),
		}),
	],
	build: {
		lib: {
			entry: "./src/index.ts",
			formats: ["es"],
			fileName: "index",
		},
		outDir: "./dist",
		rollupOptions: {
			external: [
				"react",
				"react-dom",
				"react/jsx-runtime",
				// "react/jsx-dev-runtime",
				"@wizardkit/core",
				"@wizardkit/state",
			],
		},
	},
});
