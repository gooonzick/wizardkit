import { defineConfig } from "vite";
import dts from "vite-plugin-dts";
import { withRelativeExtensions } from "../../scripts/dts-extensions.mjs";

export default defineConfig({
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
			name: "WizardState",
			fileName: "index",
			formats: ["es"],
		},
		outDir: "./dist",
		rollupOptions: {
			// Never bundle core (nor any of its subpath entries): consumers must
			// share one copy of the machine and error classes
			// (`instanceof WizardValidationError` etc.).
			external: [/^@wizardkit\/core(\/|$)/],
		},
	},
});
