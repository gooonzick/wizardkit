---
"@wizardkit/core": patch
"@wizardkit/state": patch
"@wizardkit/react": patch
"@wizardkit/svelte": patch
"@wizardkit/solid": patch
"@wizardkit/vue": patch
---

The type declarations resolve in a project that resolves like Node, and the packages state their license.

**Types under `"moduleResolution": "node16"` / `"nodenext"`.** The declaration files of `@wizardkit/core`, `@wizardkit/state`, `@wizardkit/react`, `@wizardkit/svelte` and `@wizardkit/solid` imported each other without a file extension (`from './machine/wizard-machine'`), which Node's resolution does not follow in an ES module package. In such a project every import from these packages was typed `any` without an error when `skipLibCheck` was on, and the declarations failed to compile when it was off. The relative imports now carry their extension (`./machine/wizard-machine.js`), which a bundler's resolution accepts as well. `@wizardkit/vue` ships one bundled declaration file and was not affected. Nothing changes at run time.

**`license` in `package.json`.** Every package had the MIT `LICENSE` file but no `license` field, so npm showed no license. The field is now `"MIT"`.
