---
"@wizardkit/core": patch
"@wizardkit/state": patch
"@wizardkit/react": patch
"@wizardkit/vue": patch
"@wizardkit/svelte": patch
"@wizardkit/solid": patch
---

`combineValidators()` no longer causes an unhandled promise rejection when one validator throws synchronously and one before it rejects.

The combined validator rejected with the thrown error, as it still does, but nothing handled the rejection of the other validator. In Node that ends the process by default; in a browser it was reported as an uncaught error. A validator that throws synchronously now also no longer keeps the validators after it from running, the same as one that rejects.
