import { existsSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import ts from "typescript";

const WRITTEN_EXTENSIONS = new Set([".js", ".mjs", ".cjs", ".json"]);
const SOURCE_EXTENSIONS = [".ts", ".tsx"];

/**
 * A `beforeWriteFile` hook for `vite-plugin-dts` that writes every relative
 * import of a declaration file the way Node resolves it: `./x` becomes
 * `./x.js`, a directory becomes `./dir/index.js`.
 *
 * TypeScript emits declarations with the specifiers of the source, which have
 * no extension. A project that resolves like Node (`"moduleResolution":
 * "node16"` or `"nodenext"`) cannot follow those from an ES module package:
 * with `skipLibCheck` every export of the package silently becomes `any`,
 * without it the declarations do not compile. A bundler's resolution accepts
 * both spellings.
 *
 * The file is parsed, so an import in the example of a doc comment stays as
 * it was written. The build fails on a specifier that matches no source
 * file: a declaration is never published with an import nobody can follow.
 *
 * @param {string} packageDir
 * @param {{ srcDir?: string; outDir?: string }} [dirs]
 * @returns {(filePath: string, content: string) => { content: string }}
 */
export function withRelativeExtensions(
	packageDir,
	{ srcDir = "src", outDir = "dist" } = {},
) {
	const src = resolve(packageDir, srcDir);
	const out = resolve(packageDir, outDir);

	return (filePath, content) => {
		const sourceDir = join(src, relative(out, dirname(filePath)));
		const file = ts.createSourceFile(
			filePath,
			content,
			ts.ScriptTarget.Latest,
			false,
		);

		let written = "";
		let end = 0;
		for (const literal of relativeSpecifiers(file)) {
			const specifier = withExtension(sourceDir, literal.text);
			if (specifier === undefined) {
				throw new Error(
					`${relative(packageDir, filePath)}: cannot resolve "${literal.text}" from ${relative(packageDir, sourceDir)}`,
				);
			}
			// Between the quotes: the quote style of the emit is kept.
			const start = literal.getStart(file) + 1;
			written += content.slice(end, start) + specifier;
			end = literal.end - 1;
		}

		return { content: written + content.slice(end) };
	};
}

/**
 * The relative module specifiers of a declaration file, in source order.
 *
 * @param {ts.SourceFile} file
 * @returns {ts.StringLiteral[]}
 */
export function relativeSpecifiers(file) {
	/** @type {ts.StringLiteral[]} */
	const found = [];

	/** @param {ts.Node | undefined} node */
	const take = (node) => {
		if (node && ts.isStringLiteral(node) && /^\.{1,2}(\/|$)/.test(node.text)) {
			found.push(node);
		}
	};

	/** @param {ts.Node} node */
	const visit = (node) => {
		if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
			take(node.moduleSpecifier);
		} else if (ts.isImportTypeNode(node)) {
			// `import("./x").Type`
			if (ts.isLiteralTypeNode(node.argument)) {
				take(node.argument.literal);
			}
		} else if (
			ts.isImportEqualsDeclaration(node) &&
			ts.isExternalModuleReference(node.moduleReference)
		) {
			take(node.moduleReference.expression);
		}
		ts.forEachChild(node, visit);
	};
	visit(file);

	return found.sort((a, b) => a.pos - b.pos);
}

/**
 * @param {string} sourceDir
 * @param {string} specifier
 * @returns {string | undefined}
 */
function withExtension(sourceDir, specifier) {
	if (WRITTEN_EXTENSIONS.has(extname(specifier))) {
		return specifier;
	}
	const target = join(sourceDir, specifier);
	if (SOURCE_EXTENSIONS.some((extension) => existsSync(target + extension))) {
		return `${specifier}.js`;
	}
	if (
		SOURCE_EXTENSIONS.some((extension) =>
			existsSync(join(target, `index${extension}`)),
		)
	) {
		return `${specifier.replace(/\/$/, "")}/index.js`;
	}
	return undefined;
}
