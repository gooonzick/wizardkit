---
"@wizardkit/core": patch
"@wizardkit/state": patch
"@wizardkit/react": patch
"@wizardkit/vue": patch
"@wizardkit/svelte": patch
"@wizardkit/solid": patch
---

An operation that waited for the load of a lazy step no longer calls the step's validator when the session ended while it was being resumed.

`goNext()`, `submit()` and `goTo()` load the current step first when it is lazy, and then validate it. A `destroy()`, `reset()`, `cancel()` or `restore()` that landed in the microtask between the end of the load and the resumption of the operation went unnoticed there: the validator was called once more, on a destroyed wizard or with the data of the new session. The operation resolved `"superseded"` and wrote nothing, as it should; now it also calls nothing. Nothing to change in your code.
