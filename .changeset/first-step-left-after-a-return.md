---
"@wizardkit/core": patch
"@wizardkit/state": patch
"@wizardkit/react": patch
"@wizardkit/vue": patch
"@wizardkit/svelte": patch
"@wizardkit/solid": patch
---

A lazy first step that the user left and came back to with `goTo(id, { skipLifecycle: true })` is left by one rule, whether its first load has arrived by then or not.

The next move away from it awaits the load and runs the step's `onLeave` (and `events.onStepLeave`), as for every lazy step that was arrived at with `skipLifecycle`. Until now that depended on timing: while the very first load was still in flight the move did not wait and skipped both, as if the user had never left the step. Nothing changes for a first step that was not left before, or that was come back to in any other way.
