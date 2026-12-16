// Fails when a published declaration file has a relative import without an
// extension (see dts-extensions.mjs for why that matters). Run after a build
// and again before a publish. Only the build of a package writes into its
// `dist`: `tsc --build` emits into `.tsbuild/build` (tsconfig.build.json). A
// project that emitted into `dist` again would put the extensionless
// specifiers of the source back, which is what this catches.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { relativeSpecifiers } from "./dts-extensions.mjs";

const root = join(import.meta.dirname, "..");
const packages = ["core", "state", "react", "vue", "svelte", "solid"];

/** @param {string} dir @returns {string[]} */
function declarations(dir) {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) {
			return declarations(path);
		}
		return path.endsWith(".d.ts") ? [path] : [];
	});
}

const problems = [];
let checked = 0;

for (const name of packages) {
	const dist = join(root, "packages", name, "dist");
	const files = declarations(dist);
	if (files.length === 0) {
		problems.push(`packages/${name}/dist has no declaration files`);
	}
	for (const path of files) {
		const file = ts.createSourceFile(
			path,
			readFileSync(path, "utf8"),
			ts.ScriptTarget.Latest,
			false,
		);
		for (const literal of relativeSpecifiers(file)) {
			checked++;
			if (!/\.(js|mjs|cjs|json)$/.test(literal.text)) {
				problems.push(`${relative(root, path)}: "${literal.text}"`);
			}
		}
	}
}

if (problems.length > 0) {
	console.error(
		`Relative imports without an extension in published declarations:\n${problems.join("\n")}`,
	);
	process.exit(1);
}
console.log(
	`${checked} relative imports in declarations, all with an extension`,
);
