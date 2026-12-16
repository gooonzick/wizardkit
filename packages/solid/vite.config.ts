import { defineConfig } from "vite";
import dts from "vite-plugin-dts";
import { withRelativeExtensions } from "../../scripts/dts-extensions.mjs";

export default defineConfig({
	// NOTE: `vite-plugin-solid` is deliberately NOT used here. `src/` contains no
	// JSX (WizardProvider is built with `createComponent`), so the library is plain
	// TypeScript and needs no `"solid"` export condition.
	plugins: [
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
		emptyOutDir: true,
		rollupOptions: {
			external: [
				"solid-js",
				"solid-js/web",
				"@wizardkit/core",
				"@wizardkit/state",
			],
		},
	},
});
