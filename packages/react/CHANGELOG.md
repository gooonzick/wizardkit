# @wizardkit/react

## 2.0.1

### Patch Changes

- ca7b546: `combineValidators()` no longer causes an unhandled promise rejection when one validator throws synchronously and one before it rejects.

  The combined validator rejected with the thrown error, as it still does, but nothing handled the rejection of the other validator. In Node that ends the process by default; in a browser it was reported as an uncaught error. A validator that throws synchronously now also no longer keeps the validators after it from running, the same as one that rejects.

- 33ee695: A lazy first step that the user left and came back to with `goTo(id, { skipLifecycle: true })` is left by one rule, whether its first load has arrived by then or not.

  The next move away from it awaits the load and runs the step's `onLeave` (and `events.onStepLeave`), as for every lazy step that was arrived at with `skipLifecycle`. Until now that depended on timing: while the very first load was still in flight the move did not wait and skipped both, as if the user had never left the step. Nothing changes for a first step that was not left before, or that was come back to in any other way.

- 4915c9d: An operation that waited for the load of a lazy step no longer calls the step's validator when the session ended while it was being resumed.

  `goNext()`, `submit()` and `goTo()` load the current step first when it is lazy, and then validate it. A `destroy()`, `reset()`, `cancel()` or `restore()` that landed in the microtask between the end of the load and the resumption of the operation went unnoticed there: the validator was called once more, on a destroyed wizard or with the data of the new session. The operation resolved `"superseded"` and wrote nothing, as it should; now it also calls nothing. Nothing to change in your code.

- Updated dependencies [ca7b546]
- Updated dependencies [33ee695]
- Updated dependencies [4915c9d]
  - @wizardkit/core@2.0.1
  - @wizardkit/state@2.0.1

## 2.0.0

### Major Changes

- 1dd118b: A validation writes only an answer that is still about the step and the question at hand, a validator that throws shows in the validation state, and a navigation or a submit never acts on data it did not validate.

  **A navigation or a submit is dropped when its data changes.** In 1.x `goNext()`, `goTo()` and `submit()` validated the data they found when they started and went on with the data they found when the validator returned: what was typed during a slow check left the step unvalidated, and `onSubmit` and `onComplete` received values no validator had seen. Now the operation is decided on the data its validator was given. If the data changes (an `updateField` / `updateData` / `setData` that changes a top-level field, the changes `onDataChange` reports) after the validator was called and before the step has been left or the completion handler has been called, the operation is dropped at its next step:

  - nothing further runs: no `onSubmit`, no plugin that has not been asked yet, no `onLeave`, no `onComplete`, and none of their events;
  - the wizard stays on its step with the status and the validation state it had and reports nothing; the machine's promise resolves, as for an operation that a `reset()` superseded. The wizard notices the change when the code it was waiting for returns: a change of the data does not interrupt a hook and does not free the wizard before that;
  - the same call made again starts from the validator. The machine does not retry on its own, so what had run (`onSubmit`, a plugin that said yes, `onLeave`) runs a second time only when the user asks again.

  This holds wherever the operation was waiting before it was committed: the validator, `onSubmit`, an async resolver, the load of a lazy target, a plugin's `beforeTransition`, `onLeave`. A change during `onComplete` or during the `onEnter` of the target comes after the commit and drops nothing (see the changeset "Every call into user code is a session boundary" for the completion boundary). `goPrevious()`, `goBack()` and `goTo()` with `skipValidation` validate nothing and are never dropped. A dependent field written by an `onDataChange` listener in response to another write is part of that write.

  **The validation state belongs to the latest validation of the current step.** A `validate()` that a newer validation of the step overtook (another `validate()`, or the validation of a navigation or a submit), or whose step was left meanwhile, no longer writes `isValid` / `validationErrors` and no longer clears an `"error"` mark; it resolves what its validator answered and fires no `onValidation`. The validation a navigation or a submit runs for itself is the one exception: the verdict it acts on is written whenever the data is still what it validated, also when a `validate()` started after it answered first, so that a refused move always shows why. In 1.x the older answer replaced the newer one, a late "valid" cleared the error of a refused move, and the errors of the step a user had left appeared on the step they were on.

  **A validator that throws shows in the validation state.** `isValid` is `false` and `validationErrors` is `{ general: "Validation error occurred" }`, which is what `validate()` resolves and what the `WizardValidationError` of the refused move carries; `onValidation` fires with that verdict. In 1.x the state kept the verdict of the validation before, so a step could be `"error"` with `isValid: true`. `validate()` on a lazy step whose load fails writes its `{ general: "Failed to load step" }` the same way. The exception still goes to `onError`, once.

  **Overlapping validations are reported correctly.** Whether a failure was reported already is known per call instead of in one flag of the machine: a `goNext()` that is refused while another `validate()` threw is no longer missing from `onError`, and one thrown validator is no longer reported twice when a `validate()` starts right after it.

  **A superseded `machine.validate()` resolves `{ valid: false, errors: { general: "Validation error occurred" } }` in every case**, as the guide said: also when its validator answers after the `reset()`, `cancel()`, `restore()` or `destroy()`. In 1.x it resolved the validator's own answer then, so `if ((await machine.validate()).valid)` went on with a wizard that had been reset.

  **Migration**

  - Disable the inputs of a step while `isNavigating` or `isSubmitting` is on if your validators, hooks or plugins take time: a keystroke during a slow check now costs the user the click, where it slipped through unvalidated before.
  - Do not write wizard data from a validator, a guard, a resolver, `beforeTransition` or `onLeave`: the write is a change and drops the operation that called the hook. An `onSubmit` that has something to store returns it as a patch (see the changeset "Every call into user code is a session boundary"); anything else a hook learns goes into the context, or is written in the `onEnter` of the next step.
  - Derive dependent fields in `onDataChange` (it runs inside the write), or write a field and what depends on it in one `updateData()` before navigating; not in a framework effect that runs after a handler which wrote a field and navigated: a write that lands before the step has been left drops that navigation.
  - Make `onSubmit` and `onLeave` safe to run twice for one step: a dropped operation has run them, and the next click runs them again.
  - If you render every entry of `validationErrors`, decide what to show for the `general` entry of a failed check, which appears next to the error `onError` receives.
  - Remove request counters and step comparisons that ignored stale validation answers, and `onError` counting that worked around the lost or doubled report.

  See [Migrating to 2.0](https://wizardkit.dev/guide/migrating-to-v2#validation-and-data-that-changes).

- 1dd118b: `destroy()` is terminal, `cancel()` owns the wizard while it runs, and a superseded operation neither blocks nor reports into the session after it.

  **`destroy()` is terminal.** In 1.x it tore down the plugins and left a working wizard: a `submit()` that was waiting for its validator when a component unmounted went on to run `onSubmit` and `onComplete`, and every method could still be called. Now a destroyed wizard does nothing more, from the call on:

  - an operation in flight stops at its next step (no further hook, no `onComplete`, no event) and its promise resolves;
  - `goNext`, `goPrevious`, `goBack`, `goTo`, `goToStep`, `submit` and `cancel` reject with the new `WizardDestroyedError`, without running user code and without calling `onError`. In a binding, navigation and `submit` resolve `false`;
  - `validate()` and `validateAll()` run no validator and answer "not valid" (`{ valid: false, errors: { general: "Validation error occurred" } }` and `{ valid: false, steps: [], firstInvalidStepId: null, invalidStepIds: [] }`); `canSubmit()` resolves `false`; `preloadStep()` resolves without loading;
  - `updateData`, `updateField`, `setData`, `reset`, `restore`, `setStepStatus` and `clearHistory` do nothing and do not throw;
  - the frozen state (`snapshot`, `currentStep`, `serialize()`, `getStepStatus()`, `visited`, `history`) keeps answering, without calling any code of the application. The questions that are answered by calling guards and resolvers (`getNextStepId()`, `getPreviousStepId()`, `getAvailableSteps()`, `canNavigateToStep()`) answer "none" without calling them.

  **`cancel()` owns the wizard while its handlers run.** `isBusy` is `true` (a binding shows `isNavigating`, which no longer turns off when another call settles meanwhile), and navigation and `submit()` are refused as busy, so a wizard that is being abandoned cannot complete. A second `cancel()` while one is pending joins it: it returns the same promise and the handlers run once. A `reset()` or a `restore()` during a pending cancel supersedes it: the cancel does not reset a second time, so what is entered after the reset stays.

  **`reset()`, `cancel()` and `restore()` free the wizard at once.** The busy lock belongs to the operation that took it and goes with it. In 1.x a superseded navigation kept the lock until its own code returned, and a wizard whose abandoned request hung refused every move for good.

  **A superseded operation fails quietly.** When the request of an operation that a `reset()`, `cancel()`, `restore()` or `destroy()` superseded fails late, the error is no longer delivered to `onError` and to plugin `onError` with the step and data of the new session, and the machine's promise resolves instead of rejecting. This covers `onSubmit`, `onLeave`, `onEnter`, `onComplete`, resolvers, guards, a plugin's `beforeTransition`, cancel handlers and the `onEnter` of the first step.

  **Migration**

  - Remove "still mounted" flags and instance checks that ignored a completion arriving after an unmount. Do not reuse a machine after `destroy()`: create a new one.
  - A `cancel()` that runs after the owner of the wizard has destroyed it rejects with `WizardDestroyedError` without calling `onCancel`. That is usually the case for the cleanup of an effect in the component that created the wizard, or below it. Call `cancel()` in the handler that closes the wizard, before the unmount.
  - Disable navigation with `isNavigating` / `isBusy` during a slow cancel; both are on for the whole of it. Await the first `cancel()` if you mean to run the handlers a second time.
  - If you relied on `onError` to learn that a request of an abandoned session failed, report it from the hook itself.

  See [Migrating to 2.0](https://wizardkit.dev/guide/migrating-to-v2#reset-cancel-and-destroy).

- 1dd118b: The entry of the first step goes on only on the state it belongs to, no operation waits for the replayed entry of a lazy first step, `restore()` checks the copy of the data it installs, and an unreadable error message no longer replaces a load error.

  **The entry of the first step goes on only on the state it belongs to.** Every wait of the entry (the load of a lazy first step, each part of its `onEnter`, the refresh of its function guards) is followed by one check of the session, of the entry and of a move that took it away, made right before the entry calls your code or announces anything. When a listener of a rollback's state change resets or restores the wizard first, the entry that was given back ends there: `onStepEnter` of the first step no longer fires on the restored step, and a lazy first step's `onEnter` no longer starts there. The loaded `onEnter` of a lazy first step whose skeleton has an `onEnter` too waits while a move that left the step is undecided, and runs only when the move is taken back (it used to run on the step the move went to). A `cancel()` whose handler is still pending ends an entry that was waiting for such a move. An `onEnter` of the first step that resets, restores or destroys the wizard and then throws at once no longer adds a state change (or a report) of the entry it ended to the new session.

  **No operation waits for the replayed entry of a lazy first step.** When the load of a lazy first step fails, its entry (`onEnter`, `onStepEnter`) is made by the next operation that validates the step. Only that operation waits for it. Until now every operation that used the step meanwhile (another `validate()`, a `goNext()`, a `submit()`, leaving the step) waited for that `onEnter` as well, so a hook that awaited an operation it had started itself (`await wizard.goNext()`, or a `validate()` after its first `await`) waited for itself: the hook never ended and the wizard stayed busy. Such operations now run next to the hook, as they do next to the `onEnter` of a first step that loaded at once (a navigation is still refused as busy while the navigation that started the entry is waiting for the hook). The operation that started the entry validates after the hook, and its verdict is the one the state keeps. The replayed entry is that entry, late, and follows its rules: a move that leaves the step ends it (no `onStepEnter`, also when the user comes back before the hook has settled), and a move that is taken back gives it back.

  **`restore()` checks the copy of the data it installs.** What the wizard keeps is a structured clone of `data`, and that clone must be a plain record: a `Map`, a `Date`, an array or a primitive is refused with `WizardRestoreError`, whatever prototype the payload shows. The payload's own prototype is not looked at: plain data from another realm, data without a prototype and data with a `Symbol.toStringTag` pass, and an instance of a class is installed as a plain object with its own fields. Every field of the payload, and every entry of its lists and records, is read once, so what is checked is what is installed, also for a getter or a proxy that answers differently the next time.

  **An unreadable error message.** An `Error` whose `message` getter throws no longer replaces the `WizardStepLoadError` of a failed lazy load (`preloadStep()` rejected with the getter's error): the message says `"An error whose message cannot be read was thrown"` and the original stays its `cause`. The `_error` of `validateAll()` and the warnings of the logging and persistence plugins use the same text instead of throwing.

  **Migration.** Nothing to change for code that passes `restore()` the parsed JSON or a spread object. A test that relied on the loaded `onEnter` of a lazy first step running while a move away from it was still entering its target waits for that move now. Code that relied on a second operation waiting for the replayed `onEnter` of a lazy first step whose load had failed (a validator that needs what the hook prepares) awaits the operation that replayed the entry first, or does that work in the validator.

- 1dd118b: A move that is taken back finishes the entry of the first step, a left entry stays silent, `restore()` takes plain data only, reporting never throws, and no loading flag outlives a destroyed wizard.

  **A move that is taken back finishes the entry of the first step.** When a navigation leaves the first step while its entry is pending and is then taken back (its target failed to enter), the entry is given back. If it settled while the target was being entered, it is now finished right after the rollback, as if it had settled in place: `onStepEnter` of the first step is announced (or the failure of its `onEnter` is reported, phase `"lifecycle"`), its function guards are asked, and a state change says `isEntering: false`. A lazy first step whose load settled meanwhile goes on to its `onEnter`. Before, such an entry was lost: nothing was announced and `isEntering` stayed `true` for good.

  **A left entry stays silent.** An entry of the first step whose function `enabled` guards were still deciding when the user left the step no longer emits a state change on the step the wizard moved to, nor reports a failure of those guards.

  **`restore()` installs a copy of the data.** The wizard keeps a structured clone of `data`, never the object it is given: an instance of a class comes back as a plain object with its own fields, without its prototype (documented now; a payload parsed in an iframe passes as before). A value that cannot even be looked at (a revoked `Proxy`) is refused with `WizardRestoreError` instead of a `TypeError`.

  **Reporting never throws.** A revoked `Proxy` thrown or rejected by a hook, a validator, a loader or an adapter no longer makes `reset()`, `validate()`, a lazy load's `WizardStepLoadError` or the persistence plugin throw a `TypeError` (`instanceof Error` itself throws for it): it is reported as an `Error` with the message `"A value that is not an Error was thrown"` and the value as `cause`, like a value that cannot be printed. `toError()` of `@wizardkit/state` does the same.

  **No loading flag outlives a destroyed wizard.** `WizardStateManager.destroy()` turns every loading flag off (`isNavigating`, `isValidating`, `isSubmitting`, `isLoadingStep`, `isEntering`), tells the subscribers it still has once, before it drops them, and keeps the slice all-idle: the operation that was in flight turns nothing back on when it ends. The Vue binding destroys the manager before it stops mirroring the slice. Before, a flag that was on when a component unmounted stayed `true` for good in the refs, stores and signals that outlived it (Vue, both Svelte APIs, Solid).

  **Migration.** If you pass `restore()` an instance of a class, rebuild the model from `snapshot.data` where you need its methods: the wizard holds a plain copy. Code that waited for `onStepEnter` of the first step after a failed move no longer waits for ever. See "`isEntering`", "A refused `restore()` changes nothing, and the whole payload is checked" and "Loading flags follow the session that owns them" in the migration guide.

- 1dd118b: A guard or a resolver that fails while the wizard only describes its state is reported once and never as an unhandled rejection, guard combinators stay synchronous, and the progress and the step statuses agree with each other on a finished wizard.

  **No unhandled rejection from reading the state.** For `progress.isLastStep` the wizard calls the `next` transition of the current step and the `enabled` guard of the step it leads to when its state is read, and cannot wait for a promise there. In 1.x it dropped that promise: an `async` resolver or guard that rejected was an unhandled rejection on every read of a new state, in a binding on every keystroke. Now the promise is handled, and a failure found there, by a throw or by a rejection, is reported through `onError` (plugins: phase `"transition"`) once for the step and the data it failed for. A rejection that arrives when the wizard has left that state (another step, other data, a `reset()` / `cancel()` / `restore()` / `destroy()`) is dropped. The transition and the guard are called once per step and data, where 1.x called them, and reported a throw, once per state change: a validation verdict or a status written on the same step asks and reports nothing again, and a `goTo()` that leaves a step whose resolver fails no longer reports that failure during a move that goes through. The navigation that needs the answer still asks again and reports its own failure.

  **`andGuards`, `orGuards` and `notGuard` are as synchronous as their parts.** They returned an `async` function whatever their parts were. Now a combined guard returns a boolean while every guard it asks returns one, and a promise from the first guard on that returns one; the guards are asked in order and no further than the one that decides, as before. A wizard guarded with combinators of plain functions is a synchronous graph: `progress.isLastStep` is `true` on its last step, where it was `false`. The type is unchanged (`StepGuard<T>`).

  **Completing the wizard asks the guards again.** The function `enabled` guards are asked about the final data, before `definition.onComplete`, and the answers are applied in the state change that announces the completion: a step the last answer closes is `"skipped"`, where it stayed `"pristine"` and counted in the progress. A guard that fails there does not fail the completion and is reported once.

  **A completed wizard reports `progress.percentage === 100`.** In 1.x a wizard that ended early, jumped over steps with `goTo()` or left a step with Back completed below 100%, against the documentation. The other fields stay truthful: `completedSteps` counts the steps whose status is `"completed"` and is not raised to `enabledSteps`. Before completion the percentage is `completedSteps / enabledSteps` as before, so 100 does not imply `isCompleted`.

  **`clearHistory()` keeps disabled steps skipped.** A step that a function guard had closed stays `"skipped"` in the state change of the call, where it became `"pristine"` and counted in the progress until the next navigation, and the function guards are asked again with the current data, as after `reset()`. An answer about data that was written while the guard was deciding is not used: the guards are asked again about the data as it is.

  **`validateAll({ updateStatuses: true })` takes its marks off again.** It only ever added `"error"` marks. Now a call also takes off the marks an earlier such call put on steps that are valid now, or no longer validated because their guard says no, and gives each step back the status the mark replaced (`"completed"`, `"visited"`, `"pristine"`, and `"active"` or `"completed"` for the current step; `"skipped"` at once for a step that is disabled now). `validate()` on the current step takes such a mark off the same way. Marks that are not its own stay: from a refused `goNext()` / `goTo()` / `submit()`, from `setStepStatus()`, from a `restore()`d state.

  **Migration**

  - Remove `.catch(() => {})` wrappers, `unhandledRejection` filters and "always throw synchronously" rules for resolvers and guards. If you count `onError` calls: a rejecting `async` resolver or guard is now reported when a bare machine's snapshot is read (once per step and data), and in a binding once by the machine next to the report of the navigation slice; a throwing one is reported once per step and data instead of once per state change.
  - If you call a combined guard yourself and use `.then()` on its result, `await` it or use `evaluateGuard()`. Remove workarounds for `isLastStep: false` on a last step guarded with a combinator.
  - Remove code that forced a progress bar to 100% on `isCompleted`. If you derived "every step was completed" from `percentage === 100`, compare `completedSteps` with `enabledSteps`.
  - A wizard with function guards asks them once more on completion, before `onComplete`; a change of the data while they answer drops the `submit()` / `goNext()`.
  - Remove code that cleared `validateAll`'s marks by hand. A mark you want to keep whatever the next run finds is set with `setStepStatus(stepId, "error")`.
  - `clearHistory()` on a wizard with function guards may emit a second `onStateChange` when the data changed since the last navigation.

  See [Migrating to 2.0](https://wizardkit.dev/guide/migrating-to-v2#guards-progress-and-step-statuses).

- 1dd118b: Event listeners are observers, a move that is still entering its target is never the saved draft, and plugins that leave or are re-registered mid-operation no longer interfere.

  **A listener is an observer.** An `events.*` listener (a binding's callback) that throws, or an `onCancel` that rejects, is reported through `onError` and the plugins' `onError` and changes nothing else: the operation goes on to its documented end and resolves the outcome it reached. A throwing `onStepEnter` used to leave the wizard on the target with its history updated and no state change, no `afterTransition`, and a rejected navigation; now the move is announced, `afterTransition` runs, the error is reported after it (phase `"transition"`; `"lifecycle"` for the entry of the first step) and the navigation resolves `"done"` (a binding `true`). A throwing `onStepLeave`, `onSubmit` or `onComplete` no longer fails the move or the submit; a completion that was announced resolves `"done"` on every path, also when `onComplete` resets and then throws. A throwing `onReset` no longer makes `reset()` throw and leave `isEntering` on: the plugins hear of the reset and the first step is entered. A failing `onCancel` event is reported after the reset and `cancel()` resolves (a failing `definition.onCancel` still rejects). A throwing `onError` is logged with `console.error`, and the plugins still hear of the error. Hooks are unchanged: a throwing `onEnter` of a target takes the move back, and a throwing `onLeave`, `onSubmit` or `definition.onComplete` fails the operation.

  **`serialize()` leaves out a move whose target is still entering.** While the `onEnter` of a navigation's target is pending, `serialize()` reports the state a rollback would leave (the step the move started from, with its statuses, history, visited list and validation state, and the data as it is now); `snapshot` shows the target. A draft the persistence plugin saved during the entry (with `debounceMs: 0`, or a debounce that ran out) stored the target, so a reload after a failed entry skipped it. A wizard destroyed during the entry keeps serializing the step the move started from. `serialize()` no longer reads `snapshot` (it computes no progress).

  **Plugins.** A plugin whose `beforeTransition` is pending when it is removed, taken over by another wizard, or removed and registered again has no say: its answer is ignored (as an allow) and its rejection is not reported against the wizard it left. A plugin that an earlier plugin's `onInit` removes and registers again during one batch of `use(a, b)` (or the constructor) is initialised once. `createAnalyticsPlugin` seeds its session in `onInit` from the wizard as it finds it, as on a restore: visited steps count as viewed, a completed wizard is a finished session (no timer, no `onStepView`, no drop-off), so the report no longer depends on whether it is registered before or after the persistence plugin.

  **Persistence.** An `onInit` whose adapter `key` getter takes the plugin away (removes it, or registers it on another wizard) installs nothing, so a wizard's draft is never saved from the wizard whose initialisation was interrupted. A `restore()` puts the plugin in the state of the restored wizard: an unfinished draft restored after a completion is saved again (with `clearOnComplete` only `reset()` used to restart saving), a completed state is not. A load failure counts as a corrupt record for any object whose `name` is `"WizardRestoreError"`, also one from another realm, where `instanceof Error` does not hold.

  **Migration.** Read a failure of your own callback in `onError` instead of catching the rejection of a navigation, `submit()` or `cancel()`; do not throw from a callback to stop a move (validate, veto in `beforeTransition`, or throw from a hook). Code that saves `serialize()` from `onStateChange` saves the step a move started from while its target is being entered. See "A listener is an observer" and the additions under "Plugins and data notifications" and "Restore and persistence" in the migration guide.

- 1dd118b: A navigation says what became of it, a target that fails to enter is taken back, Back is refused on a completed wizard, and a binding's navigation flags no longer wait for a step the wizard has left.

  **The machine resolves a `NavigationOutcome`.** `WizardMachine.goNext()`, `goPrevious()`, `goBack()`, `goTo()`, `goToStep()` and `submit()` resolve `"done"`, `"vetoed"`, `"superseded"` or `"outdated"` (the new exported type `NavigationOutcome`) where they resolved `undefined`. `"done"` is a move that was made or a completion (also when a listener of the state change that announced it, of `onComplete` or a plugin's `afterTransition` ends the session afterwards); `"vetoed"` is a plugin's `beforeTransition` that returned `false`; `"superseded"` is a `reset()`, `cancel()`, `restore()` or `destroy()` that came first; `"outdated"` is a move dropped because the data changed while it was being decided. Refusals and failures still reject.

  **A binding resolves `false` for a vetoed, superseded or dropped move.** `goNext`, `goPrevious`, `goBack`, `goTo`, `goToStep` and `submit` of every binding resolve `true` only for `"done"`. Before, they resolved `true` for any move the machine resolved, so `if (await goNext())` took a veto, a reset during the move and a move dropped for its data for a move that was made.

  **A target whose `onEnter` fails is taken back.** The wizard stays on the step it left, with its statuses, history, visited list and validation state; one `onStateChange` says so; the error is reported once (phase `"transition"`) and the call rejects (a binding resolves `false`). The same call is a real retry. The source side has run by then (validator, `onSubmit`, `beforeTransition`, `onLeave`, `onStepLeave`) and runs again on the retry. In 1.x the wizard stayed on the half-entered target. Data written during the `onEnter` stays; a `reset()` during it supersedes the move and takes nothing back.

  **Back is refused on a completed wizard.** `goPrevious()` and `goBack()` reject with "Wizard is already completed", like the other moves, before any hook runs. `snapshot.canGoBack` is `false` on a completed wizard, and the navigation slice of a binding reports `canGoPrevious: false` and `canGoNext: false` there.

  **The navigation slice does not wait for a step the wizard has left.** `WizardStateManager` starts a computation on every change and lets the latest win: an answer (or a failure) that belongs to a step the wizard left, or to a session a `reset()` ended, is dropped. A slow `next` resolver holds up only `canGoNext` and `isLastStep`; `canGoPrevious` and `availableSteps` land a task after they are answered.

  **Migration**

  - `await machine.goNext()` keeps working. A type annotation that says a navigation method returns `Promise<void>` (a helper `(go: () => Promise<void>) => …`, a subclass that overrides one) has to say `Promise<NavigationOutcome>` or `Promise<unknown>`.
  - In a binding, a vetoed, superseded or dropped move now resolves `false`. Drop comparisons of `currentStepId` that told a veto from a move.
  - Make `onSubmit` and `onLeave` safe to run twice for one step: after a target fails to enter, the next click runs them again. Remove workarounds that kept "the step that failed to enter" and retried by going back and forth; the user presses the same button again.
  - Offer `reset()`, not Back, after the completion.
  - A test that counted navigation notifications may see the slice change twice while a resolver is slow.

  See [Migrating to 2.0](https://wizardkit.dev/guide/migrating-to-v2#navigation-outcome-and-availability).

- 3890741: Binding navigation no longer rejects.

  In the framework bindings, `goNext`, `goPrevious`, `goBack`, `goTo`, `goToStep` and `submit` now return `Promise<boolean>` and never reject. They resolve `true` when the wizard moved, submitted or completed, and `false` when it did not: validation failed, the move was refused (another navigation in flight, no step to go to, a disabled target), or something threw.

  In 1.x these methods returned `Promise<void>` and rejected, so `onClick={() => navigation.goNext()}` produced an unhandled promise rejection every time a step was invalid.

  **Migration**

  - Remove `try`/`catch` and `.catch(() => {})` around these calls. Use the result instead: `if (await navigation.goNext()) { ... }`.
  - To show a failure message, use the `onError` option. It receives every error, including `WizardValidationError` for invalid steps, which you will usually ignore there because `validationErrors` already holds the messages.
  - When no `onError` is registered, errors other than refusals are now logged with `console.error`. This includes errors thrown inside your own callbacks, which were silent before.

  `WizardMachine` in `@wizardkit/core` still throws: `machine.goNext()` rejects with `WizardValidationError` or `WizardNavigationError`. What its navigation methods resolve did change in 2.0, see the `NavigationOutcome` entry of this release.

  See [Migrating to 2.0](https://wizardkit.dev/guide/migrating-to-v2).

- 1dd118b: A plugin object serves one wizard at a time, a wizard that replaces another one starts from the draft it had not saved yet, and listeners, field watchers and plugins hear data changes in the order they were made.

  **The life of a plugin on a wizard is `onInit` … `destroy`, and two of them never overlap.** `machine.destroy()` awaited each plugin's `destroy()` before it called the next one, so a caller that could not wait (the cleanup of an effect) had destroyed only the plugin registered last when the next wizard was built from the same plugin objects in the same task. Every other plugin saw `onInit`, `onInit`, `destroy`: under React StrictMode, and on any remount with a `plugins` array defined outside the component, the persistence plugin silently stopped saving and the analytics plugin reported a drop-off for the wizard on screen. Now:

  - `machine.destroy()` and `removePlugin()` have called every `destroy()` when they return, in reverse registration order; the promise waits only for what those calls returned;
  - a wizard that is built from a plugin object another wizard still holds **takes it over**: the first wizard calls the plugin's `destroy()` and goes on without it. Several plugins taken from one wizard are torn down there in the reverse of that wizard's registration order. A plugin that a `destroy()` registers on yet another wizard stays there (the registration made last wins), and a wizard destroyed during its own take-over registers nothing. That is the order of a keyed remount in React, where the new wizard gets its plugins when it commits and the old one is destroyed afterwards;
  - `machine.use()` takes several plugins (`machine.use(a, b, c)`): they are registered together, then initialised in order, as the plugins passed to the constructor are;
  - the built-in plugins keep what they know about a wizard per life: an asynchronous teardown that is still writing when the plugin has been initialised for the next wizard writes the draft of the wizard it belongs to, and touches nothing of the new one.

  Two wizards that are on screen together need a plugin object each (they shared one, wrongly, in 1.x). A plugin with an `async destroy()` must use, after its first `await`, only what it captured before it.

  **React attaches the plugins when the wizard commits.** `useWizard` and `WizardProvider` build the machine without its plugins while they render, and attach them (`machine.use(...plugins)`) in a layout effect. A render that React does not commit (it suspends or is discarded, it throws, the first render of a StrictMode mount under React 18) takes and initialises nothing, where it used to take the plugin objects over from the wizard on screen, whose edits then reached no plugin. A plugin that changes the wizard in `onInit` (a draft restored from a synchronous storage) is still in the first paint. Plugins are not initialised during a server render any more, and code that read the restored state during the very first render pass sees it in the re-render before the paint.

  **Notification hooks are called synchronously, and fail quietly once their session is over.** `onReset`, `onDataChange` and `onError` are now called for every plugin in the same task, in registration order, like `onInit` and `onComplete`; only `beforeTransition` and `afterTransition` are awaited between plugins. A notification hook that fails is reported through `onError` with the step and the data it was called on, once the notification has reached every plugin, and not at all after the session it was called in has ended (`reset()`, `cancel()`, `restore()`) or the wizard was destroyed: it used to be reported against the step and the data of a later session, and to reach `onError` of a destroyed wizard. `onInit` is reported across a reset and leaves the plugin registered. A `destroy()` that throws during `machine.destroy()` now reaches the `onError` of the plugins that have not been torn down yet, as it did for `removePlugin()`.

  **Data changes are announced in the order they were made.** A write from inside `onDataChange` (the documented way to keep a dependent field) was announced from inside the write, so field watchers and plugins heard of the dependent field before the change that caused it, the last time with data that was out of date. Every write is still made at once; the changes are now announced one at a time, each to `onDataChange`, the field watchers and the plugins with the data before and after that change, and a write made from inside an announcement is announced after the one it was made in has reached everyone. Everything has been announced when the outermost write returns. A listener that marked its own writes with a flag around the call has to remember what it wrote instead: its own change is announced after the call has returned. Listeners that answer every change with another one are stopped: a write that would be the 101st link of a chain of writes, each made in response to the one before (from `onDataChange`, a field watcher, a plugin or `onStateChange`), is not made, and the loop is reported (phase `"data"`). Every write that is made is announced, and any number of writes side by side in response to one change is fine.

  **A write from inside an `updateData` updater is announced as what it is.** The updater's result is the new data, whole, as before; when the updater wrote to the wizard itself, its result is announced against the data with that write, so `changedFields` names the fields it takes back. They used to change without a notification.

  **A wizard that replaces another one finds its draft.** The persistence plugin wrote a pending save a microtask after `destroy()`, and the plugin of the next wizard loaded at once: inside the debounce window a remounted wizard started without what was typed last and overwrote it. Now `destroy()`, `flush()` and `clear()` call the adapter before they return (a synchronous storage is written, an asynchronous one has the request), and a plugin that loads a record starts from the snapshot another plugin of the same record still holds back, or waits for a write of it that is in flight. A held-back write is dropped once another wizard schedules a newer one for the record. `WizardPersistenceAdapter` has a new optional `key` that says which record an adapter names; `localStorageAdapter` and `sessionStorageAdapter` set it for the same storage object and key, and to `null` where there is no storage (on the server), so plugins that share such an adapter share no draft. A custom adapter that is created per mount needs a `key` (or one shared object) to take part. No two adapter calls for a record overlap, also when the adapter or `beforeSave` calls the plugin back; a record that a load throws away (of another version, expired, malformed, completed) is cleared only while nobody has scheduled a write of it since the load began; and each `onInit` settles its own `ready`.

  See "Plugins and data notifications" in the migration guide.

- 1dd118b: A refused `restore()` changes nothing, the whole payload is checked, leaving the first step ends its entry, a persistence plugin on a completed wizard stays inert, and reporting an error never fails.

  **A refused `restore()` changes nothing.** `restore()` prepares and checks everything it puts in place before it supersedes the work in flight or assigns anything. Data that cannot be cloned used to throw a `DataCloneError` after the pending navigation had been superseded and the history replaced; now it is refused with `WizardRestoreError` (the clone error as its `cause`), the navigation goes on, and in a binding no loading flag changes (`WizardStateManager.runRestore()` retires the loading references from the restore's own state change, which a refused restore never emits).

  **The whole payload is checked.** Besides the version and the step ids, `restore()` checks the type of every field: `data` an object whose copy is a plain record, `isValid` and `isCompleted` booleans, `validationErrors` absent, `null` or a record of strings, `history` and `visitedSteps` arrays of step ids, `stepStatuses` a record of known statuses. A payload that fails throws `WizardRestoreError` before any change, and the persistence plugin clears such a stored record as corrupt. `WizardRestoreError` takes an optional `{ cause }`.

  **Leaving the first step ends its entry.** A navigation that leaves the first step while its `onEnter` (or lazy load) is pending ends that entry, eager and lazy alike: the hook runs to its end, but `onStepEnter` is not fired for it and a failure it ends with is not reported, also when the user has come back to the step meanwhile (the return is an entry of its own). `isEntering` goes off with the move. A move that is taken back (its target failed to enter) leaves the entry pending.

  **Persistence on a completed wizard stays inert.** With `clearOnComplete`, a restore of a completed state drops a save that is still held back by the debounce and clears the record, as a completion does; a plugin attached to a wizard that is already completed (`use()` after the completion, or after an earlier plugin restored a completed state) saves nothing.

  **Observers that end the session, and values that are not Errors.** An `onStateChange` listener that resets, restores, cancels or destroys the wizard and then throws is obeyed, and its throw is no longer reported into the new session; nor is a failing `onCancel` event when a listener of the cancel's own reset began another session. A thrown value that cannot be turned into a string (`Object.create(null)`) no longer makes `reset()` (or a lazy load's `WizardStepLoadError`, `validateAll()`, the persistence plugin, the state manager) throw a `TypeError`: it is reported as an `Error` with the message `"A value that is not an Error was thrown"` and the value as `cause`. `@wizardkit/state` exports `toError()`, which the bindings use for the errors they report themselves.

  **Migration.** Catch `WizardRestoreError` instead of a `DataCloneError` from `restore()`, and give a hand-built payload the types `serialize()` produces. Code that relied on `onStepEnter` of the first step after the user had already left it receives none. See "A refused `restore()` changes nothing, and the whole payload is checked", "Persistence on a completed wizard stays inert", "`isEntering`" and "A listener is an observer" in the migration guide.

- 1dd118b: `restore()` puts the state back as it was serialized and tells the plugins, and the persistence plugin clears a stored draft after a failed load only when the record is corrupt.

  **`restore()` restores the validation state as serialized.** In 1.x `restore()` wrote the serialized state and then validated the restored step on its own: a second `onStateChange` a moment later, the "required" messages of a step the user had only just arrived on, and a `serialize()` that no longer returned what was restored. Now it runs no validator: `isValid`, `validationErrors` and every step status come back as they were serialized (an explicit status of the current step too, such as a `"skipped"` set with `setStepStatus()`), the restore emits one `onStateChange` of its own, and `serialize()` → `restore()` → `serialize()` is a round trip. A stale `isValid: true` lets nothing through, because `goNext()`, `goTo()`, `submit()` and `canSubmit()` validate the step themselves. A lazy step restored before it was loaded is still loaded at once, without being validated; its load is announced like any other, so the restore's state change is followed by two more (`isLoadingStep` on, then off). To show the verdict for the restored data right away, call `validate()` (`actions.validate()`) after the restore.

  **Plugins are told about a restore.** `WizardPlugin` has a new optional hook, `onRestore(state)`, called after the `onStateChange` of every `restore()`, whoever called it, with the state as the wizard holds it. It is a notification like `onReset` (every plugin synchronously, in registration order; a failure is reported with phase `"lifecycle"`; nothing is delivered once a listener has ended the session), and a plugin whose `onInit` has not been called yet is not told (its `onInit` finds the restored state). `onReset` is documented to fire with the wizard on its initial step. `createAnalyticsPlugin` uses both: a restore starts its session on the restored step, whichever of the persistence and the analytics plugin is registered first, and `reset()` restarts it on the wizard's initial step, also after a restored session. `createLoggingPlugin` logs the restore. A persistence plugin whose asynchronous load is still out when the application restores a state of its own drops that late load (`"stale"`).

  **Only a corrupt record is cleared after a failed load.** In 1.x a stored value the built-in adapters could not parse was reported and left in the storage, to fail on every page load. Now the persistence plugin clears the record after a failed load when the failure is a `WizardRestoreError` (what the built-in adapters throw for a value that is not JSON, and what the plugin raises for a malformed envelope or a state `restore()` refuses), and keeps it for every other failure of `load()`: a custom adapter that cannot reach its server keeps the draft. As before, nothing is cleared when a write of the record was scheduled while the load was out.

  **Migration.** Call `validate()` after a restore if you relied on it; drop code that hid the messages of a restored step, or that removed an unreadable record itself. Make a custom adapter throw a `WizardRestoreError` for a stored value that is corrupt. The analytics report of a resumed session starts at the restore. See "Restore and persistence" in the migration guide.

- 1dd118b: Every call into user code is a session boundary, `onSubmit` may return a patch of the data, and a completion is not taken back once its handler has been called.

  **A callback that ends the session is obeyed at once.** The wizard looked at where it stood after every `await`, and not after the calls it makes synchronously: an event, a field watcher, an `updateData` updater, the first part of a hook or a plugin. A listener that called `reset()`, `restore()`, `cancel()` or `destroy()` from there was half obeyed. A `goNext()` whose `onStepLeave` listener reset the wizard still arrived on the next step (after a `destroy()`: on a destroyed wizard) and could write into the history of a move the listener had started; `onComplete` fired with the data of the reset wizard; `validate()` resolved "valid" for a wizard its `onValidation` listener had destroyed. Now each such call is followed by a check before anything is written, announced or asked:

  - the operation that called the listener commits nothing more, and resolves;
  - no further recipient is told: an event of a session that is over is never delivered into the one that follows (the plugins and the `onComplete` event after a reset from `onStateChange`, the watchers and plugins after a reset from `onDataChange`, the plugins after a reset from `onError`);
  - `validate()` and `validateAll()` resolve "not valid"; an `updateData` updater that ends the session writes nothing; a `reset()` whose own listener resets again is taken over by that reset, and the first step is entered once.

  **Loops stop.** `validateAll()`, a conditional transition, the walk over disabled steps, the walk over the history of `goPrevious()`, `getAvailableSteps()` and `canSubmit()` asked the next guard, resolver or validator after the wizard had been destroyed or reset. They stop now. A `validateAll()` that is superseded resolves `{ valid: false, steps: [], firstInvalidStepId: null, invalidStepIds: [] }` (it used to finish, with the remaining validators running on the data of the reset wizard). `resolveTransition()` takes an optional fourth argument, a predicate that ends a conditional transition between two branches.

  **A destroyed wizard runs none of your code.** `getNextStepId()` and `getPreviousStepId()` resolve `null`, `getAvailableSteps()` resolves `[]` and `canNavigateToStep()` resolves `false` on a destroyed wizard, without calling a guard or a resolver; reading `snapshot` calls none either (`progress.isLastStep` is what was last found out, or `false`). `destroy()` drops the field watchers, `watchField()` on a destroyed wizard registers nothing, an updater that destroys the wizard writes nothing, and a lazy step whose load answers after the destroy is not installed, so `currentStep` does not change.

  **A request that fails after the data changed is dropped with its operation.** An `onSubmit` or `onLeave` that rejects, a plugin or a resolver that throws, and a lazy target that fails to load are no longer reported, and no longer reject the call, when the data has changed since the operation validated: the move is dropped anyway, exactly as an invalid verdict about data that is gone is not shown. Once the step has been left, or the completion handler has been called, a failure is reported whatever was typed meanwhile.

  **`onSubmit` may return a patch of the data.** `SubmitHandler<T>` returns `void | DataPatch<T>`, directly or as a promise, also for a lazily loaded `onSubmit`, and the new `patchData(fields)` makes the patch: `return patchData({ orderId: order.id })`. The wizard applies it as a write of the operation itself, if the data is still what the operation validated: the write is announced like any other, does not drop the operation, is not validated again, and the transition, the plugins, `onLeave` and `onComplete` see the result. This is the supported way for `onSubmit` to store what its request produced (the id of a record). A write with `updateField()` from a validator, a guard, a resolver, `beforeTransition`, `onLeave` or `onSubmit` still drops the move.

  **The completion boundary.** The payload that was validated is captured before `definition.onComplete` is called, and the handler, every plugin's `onComplete` and the `onComplete` event receive it. Once the handler has answered, the wizard is completed, whatever was written to the data while it worked; such a write stays in `snapshot.data`. (The first 2.0 pre-releases dropped the completion instead: the handler had run, the wizard stayed open, and the next submit ran the handler again.) A handler that throws is reported also when the data changed. `reset()`, `restore()`, `cancel()` and `destroy()` during the handler still supersede the completion.

  **`cancel()` from inside its own handler no longer hangs.** `onCancel: () => machine.cancel()` was handed the promise that waits for that very handler. A `cancel()` made while a cancel handler is being called now resolves at once and does nothing. A handler must still not call `cancel()` after an `await`.

  **Loading flags follow the session that owns them** (bindings). `reset()` and `restore()` retired the loading references before _and after_ the machine's reset, and the end of a `cancel()` forced every flag off: a navigation that `onReset` or `onStateChange` had started as the first move of the new session lost `isNavigating` while it ran. The references of a session are retired once now, when it ends. `reset()` and `restore()` notify the loading slice once; when a `cancel()` starts, `isValidating` and `isSubmitting` of the work it supersedes go off at once; a `restore()` with a payload the wizard refuses leaves the flags of the work in flight alone.

  **One precedence for how an operation ended.** Superseded first, then outdated (the data changed), then vetoed: a plugin that says no after the data has changed did not veto a move that was dropped already. The outcome is internal for now and decides nothing a `Promise<void>` shows.

  **Migration**

  - An `onSubmit` that writes what it learned with `updateField()` returns it instead: `return { orderId: order.id }`.
  - Nothing for an `onSubmit` that returns something by accident (`(data) => api.save(data)`): only a value made by `patchData()` is a patch, and anything else it returns is ignored, a plain object too, as in 1.x.
  - Type your definitions (`createWizard<MyData>(...)`). `WizardDefinition<T>` and `WizardStepDefinition<T>` are invariant in `T`: a definition typed for `WizardData` is not assignable where one for your data type is expected, and `new WizardMachine(definition, ctx, data)` takes its data type from the definition.
  - Start over from the `onComplete` event, not from an `onStateChange` that sees `isCompleted`: a listener that ends the session is the last one told, and `onComplete` is the last recipient of a completion.
  - Read what was sent from the payload of `onComplete`, not from the wizard's data, if inputs can be edited while the completion handler runs.
  - Read `getNextStepId()` / `getAvailableSteps()` / `canNavigateToStep()` before you destroy a wizard, not after.
  - Do not rely on the summary of a `validateAll()` that a `reset()` overtook, or on `onError` for a request whose data was edited while it was on its way: report that from the hook.

  See [Migrating to 2.0](https://wizardkit.dev/guide/migrating-to-v2#reset-cancel-and-destroy).

- 1dd118b: Validators keep every message, a failing guard no longer makes `validateAll()` reject, the state says when the first step is still being entered, and the context helper types are wizard contexts.

  **Several messages under one key are kept.** `combineValidators` merged with `Object.assign`, so of two errors under one key (two form-level rules made with `createValidator(predicate, message)`, which both use `"general"`) the user saw the last one. `createStandardSchemaValidator` kept the last issue of a field, and of a nested object. Both now join the messages under one key with `"; "`: in the order of the validators for `combineValidators` (not the order they answered in), in the order the schema reported the issues for the schema validator; a message that is already there for the key is not repeated. The default key of a schema issue stays the first segment of its path (Zod keys and Valibot `{ key }` segments alike), and an issue without a path goes under `"general"`. `requiredFields(…, { defaultMessage })` replaces every `{field}` of the template, not only the first.

  **`mapIssueToField` decides alone.** A `mapIssueToField` that returns `undefined` (or `""`) files the issue under `"general"`; in 1.x it fell back to the first path segment. The API reference documents the default mapping, the joining, `formatMessage`, and a `mapIssueToField` that works with Valibot paths (the one it showed put every Valibot issue under `"[object Object]"`).

  **`validateAll()` resolves when an `enabled` guard fails.** A guard that throws or rejects makes its step invalid with the guard's message under `errors._error`, as a validator that throws does: the validator of the step is not called, nothing reaches `onError` or a plugin, the summary resolves (on the machine and through a binding's `validateAll` action), and with `updateStatuses: true` the step is marked `"error"`. In 1.x the call rejected and wrote nothing. It still rejects when the context's `signal` was already aborted.

  **`isEntering`.** `WizardState.isEntering` (`snapshot.isEntering`) and `isEntering` in every binding's loading slice (`LoadingState` of `@wizardkit/state`, React `loading.isEntering` / `useWizardLoading()`, Vue `loading.isEntering`, Svelte `$wizard.isEntering` and the runes getter, Solid `wizard.isEntering`) are `true` while the step a session starts on is being entered: after the machine is built, after `reset()` and after the reset of a `cancel()`, until that step's `onEnter` (and the load of a lazy first step, and the refresh of function guards) has settled. The state change that ends the entry says `false`, also when the entry failed; an entry that fails now emits that state change before its error is reported. An entry with nothing to wait for never turns the flag on. It is a flag, not a lock: nothing is refused while it is on, and `isBusy` stays `false`. A `restore()` during the entry drops it — the `onEnter` that was called runs to its end, `onStepEnter` is not fired for it, a failure it ends with is not reported, the restored step is not entered — and the restore's one state change says `isEntering: false`. It is `false` on a destroyed machine and is never serialized. `trackLoading()` and `setLoadingState()` do not accept it.

  **Context helper types.** `RouterContext`, `LoggerContext` and `ApiContext` are object type aliases now, so a value of one of them (or of an intersection of them) is accepted as a `WizardContext`; in 1.x they were interfaces without the index signature and refused (TS2345). `RouterContext["router"]`'s `navigate` and `back` may return a promise (`SyncOrAsync<void>`). The API reference lists the members of the source, and the JSDoc of `WizardData` shows a type alias (an interface must extend `Record<string, unknown>`).

  **Docs.** The Solid quick start uses one primary button, disabled only while navigating and labelled from `wizard.isLastStep`: its Next button was disabled on `canGoNext`, which is `false` on a step whose end is only found asynchronously, so the wizard could not be finished.

  **Migration.** Expect `"first; second"` where a key held one message. Make a `mapIssueToField` that returned `undefined` for "use the default" return the default itself. Drop a `catch` around `validateAll()` for a broken guard and read `errors._error`. Add `isEntering` to `WizardState` / `LoadingState` object literals and to tests that compare a whole loading slice. A module augmentation of a context helper interface no longer merges: intersect your own type. See "Validators, readiness and types" in the migration guide.

### Patch Changes

- c9ced9f: The type declarations resolve in a project that resolves like Node, and the packages state their license.

  **Types under `"moduleResolution": "node16"` / `"nodenext"`.** The declaration files of `@wizardkit/core`, `@wizardkit/state`, `@wizardkit/react`, `@wizardkit/svelte` and `@wizardkit/solid` imported each other without a file extension (`from './machine/wizard-machine'`), which Node's resolution does not follow in an ES module package. In such a project every import from these packages was typed `any` without an error when `skipLibCheck` was on, and the declarations failed to compile when it was off. The relative imports now carry their extension (`./machine/wizard-machine.js`), which a bundler's resolution accepts as well. `@wizardkit/vue` ships one bundled declaration file and was not affected. Nothing changes at run time.

  **`license` in `package.json`.** Every package had the MIT `LICENSE` file but no `license` field, so npm showed no license. The field is now `"MIT"`.

- Updated dependencies [1dd118b]
- Updated dependencies [c9ced9f]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [3890741]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
  - @wizardkit/core@2.0.0
  - @wizardkit/state@2.0.0

## 2.0.0-next.0

### Major Changes

- 1dd118b: A validation writes only an answer that is still about the step and the question at hand, a validator that throws shows in the validation state, and a navigation or a submit never acts on data it did not validate.

  **A navigation or a submit is dropped when its data changes.** In 1.x `goNext()`, `goTo()` and `submit()` validated the data they found when they started and went on with the data they found when the validator returned: what was typed during a slow check left the step unvalidated, and `onSubmit` and `onComplete` received values no validator had seen. Now the operation is decided on the data its validator was given. If the data changes (an `updateField` / `updateData` / `setData` that changes a top-level field, the changes `onDataChange` reports) after the validator was called and before the step has been left or the completion handler has been called, the operation is dropped at its next step:

  - nothing further runs: no `onSubmit`, no plugin that has not been asked yet, no `onLeave`, no `onComplete`, and none of their events;
  - the wizard stays on its step with the status and the validation state it had and reports nothing; the machine's promise resolves, as for an operation that a `reset()` superseded. The wizard notices the change when the code it was waiting for returns: a change of the data does not interrupt a hook and does not free the wizard before that;
  - the same call made again starts from the validator. The machine does not retry on its own, so what had run (`onSubmit`, a plugin that said yes, `onLeave`) runs a second time only when the user asks again.

  This holds wherever the operation was waiting before it was committed: the validator, `onSubmit`, an async resolver, the load of a lazy target, a plugin's `beforeTransition`, `onLeave`. A change during `onComplete` or during the `onEnter` of the target comes after the commit and drops nothing (see the changeset "Every call into user code is a session boundary" for the completion boundary). `goPrevious()`, `goBack()` and `goTo()` with `skipValidation` validate nothing and are never dropped. A dependent field written by an `onDataChange` listener in response to another write is part of that write.

  **The validation state belongs to the latest validation of the current step.** A `validate()` that a newer validation of the step overtook (another `validate()`, or the validation of a navigation or a submit), or whose step was left meanwhile, no longer writes `isValid` / `validationErrors` and no longer clears an `"error"` mark; it resolves what its validator answered and fires no `onValidation`. The validation a navigation or a submit runs for itself is the one exception: the verdict it acts on is written whenever the data is still what it validated, also when a `validate()` started after it answered first, so that a refused move always shows why. In 1.x the older answer replaced the newer one, a late "valid" cleared the error of a refused move, and the errors of the step a user had left appeared on the step they were on.

  **A validator that throws shows in the validation state.** `isValid` is `false` and `validationErrors` is `{ general: "Validation error occurred" }`, which is what `validate()` resolves and what the `WizardValidationError` of the refused move carries; `onValidation` fires with that verdict. In 1.x the state kept the verdict of the validation before, so a step could be `"error"` with `isValid: true`. `validate()` on a lazy step whose load fails writes its `{ general: "Failed to load step" }` the same way. The exception still goes to `onError`, once.

  **Overlapping validations are reported correctly.** Whether a failure was reported already is known per call instead of in one flag of the machine: a `goNext()` that is refused while another `validate()` threw is no longer missing from `onError`, and one thrown validator is no longer reported twice when a `validate()` starts right after it.

  **A superseded `machine.validate()` resolves `{ valid: false, errors: { general: "Validation error occurred" } }` in every case**, as the guide said: also when its validator answers after the `reset()`, `cancel()`, `restore()` or `destroy()`. In 1.x it resolved the validator's own answer then, so `if ((await machine.validate()).valid)` went on with a wizard that had been reset.

  **Migration**

  - Disable the inputs of a step while `isNavigating` or `isSubmitting` is on if your validators, hooks or plugins take time: a keystroke during a slow check now costs the user the click, where it slipped through unvalidated before.
  - Do not write wizard data from a validator, a guard, a resolver, `beforeTransition` or `onLeave`: the write is a change and drops the operation that called the hook. An `onSubmit` that has something to store returns it as a patch (see the changeset "Every call into user code is a session boundary"); anything else a hook learns goes into the context, or is written in the `onEnter` of the next step.
  - Derive dependent fields in `onDataChange` (it runs inside the write), or write a field and what depends on it in one `updateData()` before navigating; not in a framework effect that runs after a handler which wrote a field and navigated: a write that lands before the step has been left drops that navigation.
  - Make `onSubmit` and `onLeave` safe to run twice for one step: a dropped operation has run them, and the next click runs them again.
  - If you render every entry of `validationErrors`, decide what to show for the `general` entry of a failed check, which appears next to the error `onError` receives.
  - Remove request counters and step comparisons that ignored stale validation answers, and `onError` counting that worked around the lost or doubled report.

  See [Migrating to 2.0](https://wizardkit.dev/guide/migrating-to-v2#validation-and-data-that-changes).

- 1dd118b: `destroy()` is terminal, `cancel()` owns the wizard while it runs, and a superseded operation neither blocks nor reports into the session after it.

  **`destroy()` is terminal.** In 1.x it tore down the plugins and left a working wizard: a `submit()` that was waiting for its validator when a component unmounted went on to run `onSubmit` and `onComplete`, and every method could still be called. Now a destroyed wizard does nothing more, from the call on:

  - an operation in flight stops at its next step (no further hook, no `onComplete`, no event) and its promise resolves;
  - `goNext`, `goPrevious`, `goBack`, `goTo`, `goToStep`, `submit` and `cancel` reject with the new `WizardDestroyedError`, without running user code and without calling `onError`. In a binding, navigation and `submit` resolve `false`;
  - `validate()` and `validateAll()` run no validator and answer "not valid" (`{ valid: false, errors: { general: "Validation error occurred" } }` and `{ valid: false, steps: [], firstInvalidStepId: null, invalidStepIds: [] }`); `canSubmit()` resolves `false`; `preloadStep()` resolves without loading;
  - `updateData`, `updateField`, `setData`, `reset`, `restore`, `setStepStatus` and `clearHistory` do nothing and do not throw;
  - the frozen state (`snapshot`, `currentStep`, `serialize()`, `getStepStatus()`, `visited`, `history`) keeps answering, without calling any code of the application. The questions that are answered by calling guards and resolvers (`getNextStepId()`, `getPreviousStepId()`, `getAvailableSteps()`, `canNavigateToStep()`) answer "none" without calling them.

  **`cancel()` owns the wizard while its handlers run.** `isBusy` is `true` (a binding shows `isNavigating`, which no longer turns off when another call settles meanwhile), and navigation and `submit()` are refused as busy, so a wizard that is being abandoned cannot complete. A second `cancel()` while one is pending joins it: it returns the same promise and the handlers run once. A `reset()` or a `restore()` during a pending cancel supersedes it: the cancel does not reset a second time, so what is entered after the reset stays.

  **`reset()`, `cancel()` and `restore()` free the wizard at once.** The busy lock belongs to the operation that took it and goes with it. In 1.x a superseded navigation kept the lock until its own code returned, and a wizard whose abandoned request hung refused every move for good.

  **A superseded operation fails quietly.** When the request of an operation that a `reset()`, `cancel()`, `restore()` or `destroy()` superseded fails late, the error is no longer delivered to `onError` and to plugin `onError` with the step and data of the new session, and the machine's promise resolves instead of rejecting. This covers `onSubmit`, `onLeave`, `onEnter`, `onComplete`, resolvers, guards, a plugin's `beforeTransition`, cancel handlers and the `onEnter` of the first step.

  **Migration**

  - Remove "still mounted" flags and instance checks that ignored a completion arriving after an unmount. Do not reuse a machine after `destroy()`: create a new one.
  - A `cancel()` that runs after the owner of the wizard has destroyed it rejects with `WizardDestroyedError` without calling `onCancel`. That is usually the case for the cleanup of an effect in the component that created the wizard, or below it. Call `cancel()` in the handler that closes the wizard, before the unmount.
  - Disable navigation with `isNavigating` / `isBusy` during a slow cancel; both are on for the whole of it. Await the first `cancel()` if you mean to run the handlers a second time.
  - If you relied on `onError` to learn that a request of an abandoned session failed, report it from the hook itself.

  See [Migrating to 2.0](https://wizardkit.dev/guide/migrating-to-v2#reset-cancel-and-destroy).

- 1dd118b: The entry of the first step goes on only on the state it belongs to, no operation waits for the replayed entry of a lazy first step, `restore()` checks the copy of the data it installs, and an unreadable error message no longer replaces a load error.

  **The entry of the first step goes on only on the state it belongs to.** Every wait of the entry (the load of a lazy first step, each part of its `onEnter`, the refresh of its function guards) is followed by one check of the session, of the entry and of a move that took it away, made right before the entry calls your code or announces anything. When a listener of a rollback's state change resets or restores the wizard first, the entry that was given back ends there: `onStepEnter` of the first step no longer fires on the restored step, and a lazy first step's `onEnter` no longer starts there. The loaded `onEnter` of a lazy first step whose skeleton has an `onEnter` too waits while a move that left the step is undecided, and runs only when the move is taken back (it used to run on the step the move went to). A `cancel()` whose handler is still pending ends an entry that was waiting for such a move. An `onEnter` of the first step that resets, restores or destroys the wizard and then throws at once no longer adds a state change (or a report) of the entry it ended to the new session.

  **No operation waits for the replayed entry of a lazy first step.** When the load of a lazy first step fails, its entry (`onEnter`, `onStepEnter`) is made by the next operation that validates the step. Only that operation waits for it. Until now every operation that used the step meanwhile (another `validate()`, a `goNext()`, a `submit()`, leaving the step) waited for that `onEnter` as well, so a hook that awaited an operation it had started itself (`await wizard.goNext()`, or a `validate()` after its first `await`) waited for itself: the hook never ended and the wizard stayed busy. Such operations now run next to the hook, as they do next to the `onEnter` of a first step that loaded at once (a navigation is still refused as busy while the navigation that started the entry is waiting for the hook). The operation that started the entry validates after the hook, and its verdict is the one the state keeps. The replayed entry is that entry, late, and follows its rules: a move that leaves the step ends it (no `onStepEnter`, also when the user comes back before the hook has settled), and a move that is taken back gives it back.

  **`restore()` checks the copy of the data it installs.** What the wizard keeps is a structured clone of `data`, and that clone must be a plain record: a `Map`, a `Date`, an array or a primitive is refused with `WizardRestoreError`, whatever prototype the payload shows. The payload's own prototype is not looked at: plain data from another realm, data without a prototype and data with a `Symbol.toStringTag` pass, and an instance of a class is installed as a plain object with its own fields. Every field of the payload, and every entry of its lists and records, is read once, so what is checked is what is installed, also for a getter or a proxy that answers differently the next time.

  **An unreadable error message.** An `Error` whose `message` getter throws no longer replaces the `WizardStepLoadError` of a failed lazy load (`preloadStep()` rejected with the getter's error): the message says `"An error whose message cannot be read was thrown"` and the original stays its `cause`. The `_error` of `validateAll()` and the warnings of the logging and persistence plugins use the same text instead of throwing.

  **Migration.** Nothing to change for code that passes `restore()` the parsed JSON or a spread object. A test that relied on the loaded `onEnter` of a lazy first step running while a move away from it was still entering its target waits for that move now. Code that relied on a second operation waiting for the replayed `onEnter` of a lazy first step whose load had failed (a validator that needs what the hook prepares) awaits the operation that replayed the entry first, or does that work in the validator.

- 1dd118b: A move that is taken back finishes the entry of the first step, a left entry stays silent, `restore()` takes plain data only, reporting never throws, and no loading flag outlives a destroyed wizard.

  **A move that is taken back finishes the entry of the first step.** When a navigation leaves the first step while its entry is pending and is then taken back (its target failed to enter), the entry is given back. If it settled while the target was being entered, it is now finished right after the rollback, as if it had settled in place: `onStepEnter` of the first step is announced (or the failure of its `onEnter` is reported, phase `"lifecycle"`), its function guards are asked, and a state change says `isEntering: false`. A lazy first step whose load settled meanwhile goes on to its `onEnter`. Before, such an entry was lost: nothing was announced and `isEntering` stayed `true` for good.

  **A left entry stays silent.** An entry of the first step whose function `enabled` guards were still deciding when the user left the step no longer emits a state change on the step the wizard moved to, nor reports a failure of those guards.

  **`restore()` installs a copy of the data.** The wizard keeps a structured clone of `data`, never the object it is given: an instance of a class comes back as a plain object with its own fields, without its prototype (documented now; a payload parsed in an iframe passes as before). A value that cannot even be looked at (a revoked `Proxy`) is refused with `WizardRestoreError` instead of a `TypeError`.

  **Reporting never throws.** A revoked `Proxy` thrown or rejected by a hook, a validator, a loader or an adapter no longer makes `reset()`, `validate()`, a lazy load's `WizardStepLoadError` or the persistence plugin throw a `TypeError` (`instanceof Error` itself throws for it): it is reported as an `Error` with the message `"A value that is not an Error was thrown"` and the value as `cause`, like a value that cannot be printed. `toError()` of `@wizardkit/state` does the same.

  **No loading flag outlives a destroyed wizard.** `WizardStateManager.destroy()` turns every loading flag off (`isNavigating`, `isValidating`, `isSubmitting`, `isLoadingStep`, `isEntering`), tells the subscribers it still has once, before it drops them, and keeps the slice all-idle: the operation that was in flight turns nothing back on when it ends. The Vue binding destroys the manager before it stops mirroring the slice. Before, a flag that was on when a component unmounted stayed `true` for good in the refs, stores and signals that outlived it (Vue, both Svelte APIs, Solid).

  **Migration.** If you pass `restore()` an instance of a class, rebuild the model from `snapshot.data` where you need its methods: the wizard holds a plain copy. Code that waited for `onStepEnter` of the first step after a failed move no longer waits for ever. See "`isEntering`", "A refused `restore()` changes nothing, and the whole payload is checked" and "Loading flags follow the session that owns them" in the migration guide.

- 1dd118b: A guard or a resolver that fails while the wizard only describes its state is reported once and never as an unhandled rejection, guard combinators stay synchronous, and the progress and the step statuses agree with each other on a finished wizard.

  **No unhandled rejection from reading the state.** For `progress.isLastStep` the wizard calls the `next` transition of the current step and the `enabled` guard of the step it leads to when its state is read, and cannot wait for a promise there. In 1.x it dropped that promise: an `async` resolver or guard that rejected was an unhandled rejection on every read of a new state, in a binding on every keystroke. Now the promise is handled, and a failure found there, by a throw or by a rejection, is reported through `onError` (plugins: phase `"transition"`) once for the step and the data it failed for. A rejection that arrives when the wizard has left that state (another step, other data, a `reset()` / `cancel()` / `restore()` / `destroy()`) is dropped. The transition and the guard are called once per step and data, where 1.x called them, and reported a throw, once per state change: a validation verdict or a status written on the same step asks and reports nothing again, and a `goTo()` that leaves a step whose resolver fails no longer reports that failure during a move that goes through. The navigation that needs the answer still asks again and reports its own failure.

  **`andGuards`, `orGuards` and `notGuard` are as synchronous as their parts.** They returned an `async` function whatever their parts were. Now a combined guard returns a boolean while every guard it asks returns one, and a promise from the first guard on that returns one; the guards are asked in order and no further than the one that decides, as before. A wizard guarded with combinators of plain functions is a synchronous graph: `progress.isLastStep` is `true` on its last step, where it was `false`. The type is unchanged (`StepGuard<T>`).

  **Completing the wizard asks the guards again.** The function `enabled` guards are asked about the final data, before `definition.onComplete`, and the answers are applied in the state change that announces the completion: a step the last answer closes is `"skipped"`, where it stayed `"pristine"` and counted in the progress. A guard that fails there does not fail the completion and is reported once.

  **A completed wizard reports `progress.percentage === 100`.** In 1.x a wizard that ended early, jumped over steps with `goTo()` or left a step with Back completed below 100%, against the documentation. The other fields stay truthful: `completedSteps` counts the steps whose status is `"completed"` and is not raised to `enabledSteps`. Before completion the percentage is `completedSteps / enabledSteps` as before, so 100 does not imply `isCompleted`.

  **`clearHistory()` keeps disabled steps skipped.** A step that a function guard had closed stays `"skipped"` in the state change of the call, where it became `"pristine"` and counted in the progress until the next navigation, and the function guards are asked again with the current data, as after `reset()`. An answer about data that was written while the guard was deciding is not used: the guards are asked again about the data as it is.

  **`validateAll({ updateStatuses: true })` takes its marks off again.** It only ever added `"error"` marks. Now a call also takes off the marks an earlier such call put on steps that are valid now, or no longer validated because their guard says no, and gives each step back the status the mark replaced (`"completed"`, `"visited"`, `"pristine"`, and `"active"` or `"completed"` for the current step; `"skipped"` at once for a step that is disabled now). `validate()` on the current step takes such a mark off the same way. Marks that are not its own stay: from a refused `goNext()` / `goTo()` / `submit()`, from `setStepStatus()`, from a `restore()`d state.

  **Migration**

  - Remove `.catch(() => {})` wrappers, `unhandledRejection` filters and "always throw synchronously" rules for resolvers and guards. If you count `onError` calls: a rejecting `async` resolver or guard is now reported when a bare machine's snapshot is read (once per step and data), and in a binding once by the machine next to the report of the navigation slice; a throwing one is reported once per step and data instead of once per state change.
  - If you call a combined guard yourself and use `.then()` on its result, `await` it or use `evaluateGuard()`. Remove workarounds for `isLastStep: false` on a last step guarded with a combinator.
  - Remove code that forced a progress bar to 100% on `isCompleted`. If you derived "every step was completed" from `percentage === 100`, compare `completedSteps` with `enabledSteps`.
  - A wizard with function guards asks them once more on completion, before `onComplete`; a change of the data while they answer drops the `submit()` / `goNext()`.
  - Remove code that cleared `validateAll`'s marks by hand. A mark you want to keep whatever the next run finds is set with `setStepStatus(stepId, "error")`.
  - `clearHistory()` on a wizard with function guards may emit a second `onStateChange` when the data changed since the last navigation.

  See [Migrating to 2.0](https://wizardkit.dev/guide/migrating-to-v2#guards-progress-and-step-statuses).

- 1dd118b: Event listeners are observers, a move that is still entering its target is never the saved draft, and plugins that leave or are re-registered mid-operation no longer interfere.

  **A listener is an observer.** An `events.*` listener (a binding's callback) that throws, or an `onCancel` that rejects, is reported through `onError` and the plugins' `onError` and changes nothing else: the operation goes on to its documented end and resolves the outcome it reached. A throwing `onStepEnter` used to leave the wizard on the target with its history updated and no state change, no `afterTransition`, and a rejected navigation; now the move is announced, `afterTransition` runs, the error is reported after it (phase `"transition"`; `"lifecycle"` for the entry of the first step) and the navigation resolves `"done"` (a binding `true`). A throwing `onStepLeave`, `onSubmit` or `onComplete` no longer fails the move or the submit; a completion that was announced resolves `"done"` on every path, also when `onComplete` resets and then throws. A throwing `onReset` no longer makes `reset()` throw and leave `isEntering` on: the plugins hear of the reset and the first step is entered. A failing `onCancel` event is reported after the reset and `cancel()` resolves (a failing `definition.onCancel` still rejects). A throwing `onError` is logged with `console.error`, and the plugins still hear of the error. Hooks are unchanged: a throwing `onEnter` of a target takes the move back, and a throwing `onLeave`, `onSubmit` or `definition.onComplete` fails the operation.

  **`serialize()` leaves out a move whose target is still entering.** While the `onEnter` of a navigation's target is pending, `serialize()` reports the state a rollback would leave (the step the move started from, with its statuses, history, visited list and validation state, and the data as it is now); `snapshot` shows the target. A draft the persistence plugin saved during the entry (with `debounceMs: 0`, or a debounce that ran out) stored the target, so a reload after a failed entry skipped it. A wizard destroyed during the entry keeps serializing the step the move started from. `serialize()` no longer reads `snapshot` (it computes no progress).

  **Plugins.** A plugin whose `beforeTransition` is pending when it is removed, taken over by another wizard, or removed and registered again has no say: its answer is ignored (as an allow) and its rejection is not reported against the wizard it left. A plugin that an earlier plugin's `onInit` removes and registers again during one batch of `use(a, b)` (or the constructor) is initialised once. `createAnalyticsPlugin` seeds its session in `onInit` from the wizard as it finds it, as on a restore: visited steps count as viewed, a completed wizard is a finished session (no timer, no `onStepView`, no drop-off), so the report no longer depends on whether it is registered before or after the persistence plugin.

  **Persistence.** An `onInit` whose adapter `key` getter takes the plugin away (removes it, or registers it on another wizard) installs nothing, so a wizard's draft is never saved from the wizard whose initialisation was interrupted. A `restore()` puts the plugin in the state of the restored wizard: an unfinished draft restored after a completion is saved again (with `clearOnComplete` only `reset()` used to restart saving), a completed state is not. A load failure counts as a corrupt record for any object whose `name` is `"WizardRestoreError"`, also one from another realm, where `instanceof Error` does not hold.

  **Migration.** Read a failure of your own callback in `onError` instead of catching the rejection of a navigation, `submit()` or `cancel()`; do not throw from a callback to stop a move (validate, veto in `beforeTransition`, or throw from a hook). Code that saves `serialize()` from `onStateChange` saves the step a move started from while its target is being entered. See "A listener is an observer" and the additions under "Plugins and data notifications" and "Restore and persistence" in the migration guide.

- 1dd118b: A navigation says what became of it, a target that fails to enter is taken back, Back is refused on a completed wizard, and a binding's navigation flags no longer wait for a step the wizard has left.

  **The machine resolves a `NavigationOutcome`.** `WizardMachine.goNext()`, `goPrevious()`, `goBack()`, `goTo()`, `goToStep()` and `submit()` resolve `"done"`, `"vetoed"`, `"superseded"` or `"outdated"` (the new exported type `NavigationOutcome`) where they resolved `undefined`. `"done"` is a move that was made or a completion (also when a listener of the state change that announced it, of `onComplete` or a plugin's `afterTransition` ends the session afterwards); `"vetoed"` is a plugin's `beforeTransition` that returned `false`; `"superseded"` is a `reset()`, `cancel()`, `restore()` or `destroy()` that came first; `"outdated"` is a move dropped because the data changed while it was being decided. Refusals and failures still reject.

  **A binding resolves `false` for a vetoed, superseded or dropped move.** `goNext`, `goPrevious`, `goBack`, `goTo`, `goToStep` and `submit` of every binding resolve `true` only for `"done"`. Before, they resolved `true` for any move the machine resolved, so `if (await goNext())` took a veto, a reset during the move and a move dropped for its data for a move that was made.

  **A target whose `onEnter` fails is taken back.** The wizard stays on the step it left, with its statuses, history, visited list and validation state; one `onStateChange` says so; the error is reported once (phase `"transition"`) and the call rejects (a binding resolves `false`). The same call is a real retry. The source side has run by then (validator, `onSubmit`, `beforeTransition`, `onLeave`, `onStepLeave`) and runs again on the retry. In 1.x the wizard stayed on the half-entered target. Data written during the `onEnter` stays; a `reset()` during it supersedes the move and takes nothing back.

  **Back is refused on a completed wizard.** `goPrevious()` and `goBack()` reject with "Wizard is already completed", like the other moves, before any hook runs. `snapshot.canGoBack` is `false` on a completed wizard, and the navigation slice of a binding reports `canGoPrevious: false` and `canGoNext: false` there.

  **The navigation slice does not wait for a step the wizard has left.** `WizardStateManager` starts a computation on every change and lets the latest win: an answer (or a failure) that belongs to a step the wizard left, or to a session a `reset()` ended, is dropped. A slow `next` resolver holds up only `canGoNext` and `isLastStep`; `canGoPrevious` and `availableSteps` land a task after they are answered.

  **Migration**

  - `await machine.goNext()` keeps working. A type annotation that says a navigation method returns `Promise<void>` (a helper `(go: () => Promise<void>) => …`, a subclass that overrides one) has to say `Promise<NavigationOutcome>` or `Promise<unknown>`.
  - In a binding, a vetoed, superseded or dropped move now resolves `false`. Drop comparisons of `currentStepId` that told a veto from a move.
  - Make `onSubmit` and `onLeave` safe to run twice for one step: after a target fails to enter, the next click runs them again. Remove workarounds that kept "the step that failed to enter" and retried by going back and forth; the user presses the same button again.
  - Offer `reset()`, not Back, after the completion.
  - A test that counted navigation notifications may see the slice change twice while a resolver is slow.

  See [Migrating to 2.0](https://wizardkit.dev/guide/migrating-to-v2#navigation-outcome-and-availability).

- 3890741: Binding navigation no longer rejects.

  In the framework bindings, `goNext`, `goPrevious`, `goBack`, `goTo`, `goToStep` and `submit` now return `Promise<boolean>` and never reject. They resolve `true` when the wizard moved, submitted or completed, and `false` when it did not: validation failed, the move was refused (another navigation in flight, no step to go to, a disabled target), or something threw.

  In 1.x these methods returned `Promise<void>` and rejected, so `onClick={() => navigation.goNext()}` produced an unhandled promise rejection every time a step was invalid.

  **Migration**

  - Remove `try`/`catch` and `.catch(() => {})` around these calls. Use the result instead: `if (await navigation.goNext()) { ... }`.
  - To show a failure message, use the `onError` option. It receives every error, including `WizardValidationError` for invalid steps, which you will usually ignore there because `validationErrors` already holds the messages.
  - When no `onError` is registered, errors other than refusals are now logged with `console.error`. This includes errors thrown inside your own callbacks, which were silent before.

  `WizardMachine` in `@wizardkit/core` still throws: `machine.goNext()` rejects with `WizardValidationError` or `WizardNavigationError`. What its navigation methods resolve did change in 2.0, see the `NavigationOutcome` entry of this release.

  See [Migrating to 2.0](https://wizardkit.dev/guide/migrating-to-v2).

- 1dd118b: A plugin object serves one wizard at a time, a wizard that replaces another one starts from the draft it had not saved yet, and listeners, field watchers and plugins hear data changes in the order they were made.

  **The life of a plugin on a wizard is `onInit` … `destroy`, and two of them never overlap.** `machine.destroy()` awaited each plugin's `destroy()` before it called the next one, so a caller that could not wait (the cleanup of an effect) had destroyed only the plugin registered last when the next wizard was built from the same plugin objects in the same task. Every other plugin saw `onInit`, `onInit`, `destroy`: under React StrictMode, and on any remount with a `plugins` array defined outside the component, the persistence plugin silently stopped saving and the analytics plugin reported a drop-off for the wizard on screen. Now:

  - `machine.destroy()` and `removePlugin()` have called every `destroy()` when they return, in reverse registration order; the promise waits only for what those calls returned;
  - a wizard that is built from a plugin object another wizard still holds **takes it over**: the first wizard calls the plugin's `destroy()` and goes on without it. Several plugins taken from one wizard are torn down there in the reverse of that wizard's registration order. A plugin that a `destroy()` registers on yet another wizard stays there (the registration made last wins), and a wizard destroyed during its own take-over registers nothing. That is the order of a keyed remount in React, where the new wizard gets its plugins when it commits and the old one is destroyed afterwards;
  - `machine.use()` takes several plugins (`machine.use(a, b, c)`): they are registered together, then initialised in order, as the plugins passed to the constructor are;
  - the built-in plugins keep what they know about a wizard per life: an asynchronous teardown that is still writing when the plugin has been initialised for the next wizard writes the draft of the wizard it belongs to, and touches nothing of the new one.

  Two wizards that are on screen together need a plugin object each (they shared one, wrongly, in 1.x). A plugin with an `async destroy()` must use, after its first `await`, only what it captured before it.

  **React attaches the plugins when the wizard commits.** `useWizard` and `WizardProvider` build the machine without its plugins while they render, and attach them (`machine.use(...plugins)`) in a layout effect. A render that React does not commit (it suspends or is discarded, it throws, the first render of a StrictMode mount under React 18) takes and initialises nothing, where it used to take the plugin objects over from the wizard on screen, whose edits then reached no plugin. A plugin that changes the wizard in `onInit` (a draft restored from a synchronous storage) is still in the first paint. Plugins are not initialised during a server render any more, and code that read the restored state during the very first render pass sees it in the re-render before the paint.

  **Notification hooks are called synchronously, and fail quietly once their session is over.** `onReset`, `onDataChange` and `onError` are now called for every plugin in the same task, in registration order, like `onInit` and `onComplete`; only `beforeTransition` and `afterTransition` are awaited between plugins. A notification hook that fails is reported through `onError` with the step and the data it was called on, once the notification has reached every plugin, and not at all after the session it was called in has ended (`reset()`, `cancel()`, `restore()`) or the wizard was destroyed: it used to be reported against the step and the data of a later session, and to reach `onError` of a destroyed wizard. `onInit` is reported across a reset and leaves the plugin registered. A `destroy()` that throws during `machine.destroy()` now reaches the `onError` of the plugins that have not been torn down yet, as it did for `removePlugin()`.

  **Data changes are announced in the order they were made.** A write from inside `onDataChange` (the documented way to keep a dependent field) was announced from inside the write, so field watchers and plugins heard of the dependent field before the change that caused it, the last time with data that was out of date. Every write is still made at once; the changes are now announced one at a time, each to `onDataChange`, the field watchers and the plugins with the data before and after that change, and a write made from inside an announcement is announced after the one it was made in has reached everyone. Everything has been announced when the outermost write returns. A listener that marked its own writes with a flag around the call has to remember what it wrote instead: its own change is announced after the call has returned. Listeners that answer every change with another one are stopped: a write that would be the 101st link of a chain of writes, each made in response to the one before (from `onDataChange`, a field watcher, a plugin or `onStateChange`), is not made, and the loop is reported (phase `"data"`). Every write that is made is announced, and any number of writes side by side in response to one change is fine.

  **A write from inside an `updateData` updater is announced as what it is.** The updater's result is the new data, whole, as before; when the updater wrote to the wizard itself, its result is announced against the data with that write, so `changedFields` names the fields it takes back. They used to change without a notification.

  **A wizard that replaces another one finds its draft.** The persistence plugin wrote a pending save a microtask after `destroy()`, and the plugin of the next wizard loaded at once: inside the debounce window a remounted wizard started without what was typed last and overwrote it. Now `destroy()`, `flush()` and `clear()` call the adapter before they return (a synchronous storage is written, an asynchronous one has the request), and a plugin that loads a record starts from the snapshot another plugin of the same record still holds back, or waits for a write of it that is in flight. A held-back write is dropped once another wizard schedules a newer one for the record. `WizardPersistenceAdapter` has a new optional `key` that says which record an adapter names; `localStorageAdapter` and `sessionStorageAdapter` set it for the same storage object and key, and to `null` where there is no storage (on the server), so plugins that share such an adapter share no draft. A custom adapter that is created per mount needs a `key` (or one shared object) to take part. No two adapter calls for a record overlap, also when the adapter or `beforeSave` calls the plugin back; a record that a load throws away (of another version, expired, malformed, completed) is cleared only while nobody has scheduled a write of it since the load began; and each `onInit` settles its own `ready`.

  See "Plugins and data notifications" in the migration guide.

- 1dd118b: A refused `restore()` changes nothing, the whole payload is checked, leaving the first step ends its entry, a persistence plugin on a completed wizard stays inert, and reporting an error never fails.

  **A refused `restore()` changes nothing.** `restore()` prepares and checks everything it puts in place before it supersedes the work in flight or assigns anything. Data that cannot be cloned used to throw a `DataCloneError` after the pending navigation had been superseded and the history replaced; now it is refused with `WizardRestoreError` (the clone error as its `cause`), the navigation goes on, and in a binding no loading flag changes (`WizardStateManager.runRestore()` retires the loading references from the restore's own state change, which a refused restore never emits).

  **The whole payload is checked.** Besides the version and the step ids, `restore()` checks the type of every field: `data` an object whose copy is a plain record, `isValid` and `isCompleted` booleans, `validationErrors` absent, `null` or a record of strings, `history` and `visitedSteps` arrays of step ids, `stepStatuses` a record of known statuses. A payload that fails throws `WizardRestoreError` before any change, and the persistence plugin clears such a stored record as corrupt. `WizardRestoreError` takes an optional `{ cause }`.

  **Leaving the first step ends its entry.** A navigation that leaves the first step while its `onEnter` (or lazy load) is pending ends that entry, eager and lazy alike: the hook runs to its end, but `onStepEnter` is not fired for it and a failure it ends with is not reported, also when the user has come back to the step meanwhile (the return is an entry of its own). `isEntering` goes off with the move. A move that is taken back (its target failed to enter) leaves the entry pending.

  **Persistence on a completed wizard stays inert.** With `clearOnComplete`, a restore of a completed state drops a save that is still held back by the debounce and clears the record, as a completion does; a plugin attached to a wizard that is already completed (`use()` after the completion, or after an earlier plugin restored a completed state) saves nothing.

  **Observers that end the session, and values that are not Errors.** An `onStateChange` listener that resets, restores, cancels or destroys the wizard and then throws is obeyed, and its throw is no longer reported into the new session; nor is a failing `onCancel` event when a listener of the cancel's own reset began another session. A thrown value that cannot be turned into a string (`Object.create(null)`) no longer makes `reset()` (or a lazy load's `WizardStepLoadError`, `validateAll()`, the persistence plugin, the state manager) throw a `TypeError`: it is reported as an `Error` with the message `"A value that is not an Error was thrown"` and the value as `cause`. `@wizardkit/state` exports `toError()`, which the bindings use for the errors they report themselves.

  **Migration.** Catch `WizardRestoreError` instead of a `DataCloneError` from `restore()`, and give a hand-built payload the types `serialize()` produces. Code that relied on `onStepEnter` of the first step after the user had already left it receives none. See "A refused `restore()` changes nothing, and the whole payload is checked", "Persistence on a completed wizard stays inert", "`isEntering`" and "A listener is an observer" in the migration guide.

- 1dd118b: `restore()` puts the state back as it was serialized and tells the plugins, and the persistence plugin clears a stored draft after a failed load only when the record is corrupt.

  **`restore()` restores the validation state as serialized.** In 1.x `restore()` wrote the serialized state and then validated the restored step on its own: a second `onStateChange` a moment later, the "required" messages of a step the user had only just arrived on, and a `serialize()` that no longer returned what was restored. Now it runs no validator: `isValid`, `validationErrors` and every step status come back as they were serialized (an explicit status of the current step too, such as a `"skipped"` set with `setStepStatus()`), the restore emits one `onStateChange` of its own, and `serialize()` → `restore()` → `serialize()` is a round trip. A stale `isValid: true` lets nothing through, because `goNext()`, `goTo()`, `submit()` and `canSubmit()` validate the step themselves. A lazy step restored before it was loaded is still loaded at once, without being validated; its load is announced like any other, so the restore's state change is followed by two more (`isLoadingStep` on, then off). To show the verdict for the restored data right away, call `validate()` (`actions.validate()`) after the restore.

  **Plugins are told about a restore.** `WizardPlugin` has a new optional hook, `onRestore(state)`, called after the `onStateChange` of every `restore()`, whoever called it, with the state as the wizard holds it. It is a notification like `onReset` (every plugin synchronously, in registration order; a failure is reported with phase `"lifecycle"`; nothing is delivered once a listener has ended the session), and a plugin whose `onInit` has not been called yet is not told (its `onInit` finds the restored state). `onReset` is documented to fire with the wizard on its initial step. `createAnalyticsPlugin` uses both: a restore starts its session on the restored step, whichever of the persistence and the analytics plugin is registered first, and `reset()` restarts it on the wizard's initial step, also after a restored session. `createLoggingPlugin` logs the restore. A persistence plugin whose asynchronous load is still out when the application restores a state of its own drops that late load (`"stale"`).

  **Only a corrupt record is cleared after a failed load.** In 1.x a stored value the built-in adapters could not parse was reported and left in the storage, to fail on every page load. Now the persistence plugin clears the record after a failed load when the failure is a `WizardRestoreError` (what the built-in adapters throw for a value that is not JSON, and what the plugin raises for a malformed envelope or a state `restore()` refuses), and keeps it for every other failure of `load()`: a custom adapter that cannot reach its server keeps the draft. As before, nothing is cleared when a write of the record was scheduled while the load was out.

  **Migration.** Call `validate()` after a restore if you relied on it; drop code that hid the messages of a restored step, or that removed an unreadable record itself. Make a custom adapter throw a `WizardRestoreError` for a stored value that is corrupt. The analytics report of a resumed session starts at the restore. See "Restore and persistence" in the migration guide.

- 1dd118b: Every call into user code is a session boundary, `onSubmit` may return a patch of the data, and a completion is not taken back once its handler has been called.

  **A callback that ends the session is obeyed at once.** The wizard looked at where it stood after every `await`, and not after the calls it makes synchronously: an event, a field watcher, an `updateData` updater, the first part of a hook or a plugin. A listener that called `reset()`, `restore()`, `cancel()` or `destroy()` from there was half obeyed. A `goNext()` whose `onStepLeave` listener reset the wizard still arrived on the next step (after a `destroy()`: on a destroyed wizard) and could write into the history of a move the listener had started; `onComplete` fired with the data of the reset wizard; `validate()` resolved "valid" for a wizard its `onValidation` listener had destroyed. Now each such call is followed by a check before anything is written, announced or asked:

  - the operation that called the listener commits nothing more, and resolves;
  - no further recipient is told: an event of a session that is over is never delivered into the one that follows (the plugins and the `onComplete` event after a reset from `onStateChange`, the watchers and plugins after a reset from `onDataChange`, the plugins after a reset from `onError`);
  - `validate()` and `validateAll()` resolve "not valid"; an `updateData` updater that ends the session writes nothing; a `reset()` whose own listener resets again is taken over by that reset, and the first step is entered once.

  **Loops stop.** `validateAll()`, a conditional transition, the walk over disabled steps, the walk over the history of `goPrevious()`, `getAvailableSteps()` and `canSubmit()` asked the next guard, resolver or validator after the wizard had been destroyed or reset. They stop now. A `validateAll()` that is superseded resolves `{ valid: false, steps: [], firstInvalidStepId: null, invalidStepIds: [] }` (it used to finish, with the remaining validators running on the data of the reset wizard). `resolveTransition()` takes an optional fourth argument, a predicate that ends a conditional transition between two branches.

  **A destroyed wizard runs none of your code.** `getNextStepId()` and `getPreviousStepId()` resolve `null`, `getAvailableSteps()` resolves `[]` and `canNavigateToStep()` resolves `false` on a destroyed wizard, without calling a guard or a resolver; reading `snapshot` calls none either (`progress.isLastStep` is what was last found out, or `false`). `destroy()` drops the field watchers, `watchField()` on a destroyed wizard registers nothing, an updater that destroys the wizard writes nothing, and a lazy step whose load answers after the destroy is not installed, so `currentStep` does not change.

  **A request that fails after the data changed is dropped with its operation.** An `onSubmit` or `onLeave` that rejects, a plugin or a resolver that throws, and a lazy target that fails to load are no longer reported, and no longer reject the call, when the data has changed since the operation validated: the move is dropped anyway, exactly as an invalid verdict about data that is gone is not shown. Once the step has been left, or the completion handler has been called, a failure is reported whatever was typed meanwhile.

  **`onSubmit` may return a patch of the data.** `SubmitHandler<T>` returns `void | DataPatch<T>`, directly or as a promise, also for a lazily loaded `onSubmit`, and the new `patchData(fields)` makes the patch: `return patchData({ orderId: order.id })`. The wizard applies it as a write of the operation itself, if the data is still what the operation validated: the write is announced like any other, does not drop the operation, is not validated again, and the transition, the plugins, `onLeave` and `onComplete` see the result. This is the supported way for `onSubmit` to store what its request produced (the id of a record). A write with `updateField()` from a validator, a guard, a resolver, `beforeTransition`, `onLeave` or `onSubmit` still drops the move.

  **The completion boundary.** The payload that was validated is captured before `definition.onComplete` is called, and the handler, every plugin's `onComplete` and the `onComplete` event receive it. Once the handler has answered, the wizard is completed, whatever was written to the data while it worked; such a write stays in `snapshot.data`. (The first 2.0 pre-releases dropped the completion instead: the handler had run, the wizard stayed open, and the next submit ran the handler again.) A handler that throws is reported also when the data changed. `reset()`, `restore()`, `cancel()` and `destroy()` during the handler still supersede the completion.

  **`cancel()` from inside its own handler no longer hangs.** `onCancel: () => machine.cancel()` was handed the promise that waits for that very handler. A `cancel()` made while a cancel handler is being called now resolves at once and does nothing. A handler must still not call `cancel()` after an `await`.

  **Loading flags follow the session that owns them** (bindings). `reset()` and `restore()` retired the loading references before _and after_ the machine's reset, and the end of a `cancel()` forced every flag off: a navigation that `onReset` or `onStateChange` had started as the first move of the new session lost `isNavigating` while it ran. The references of a session are retired once now, when it ends. `reset()` and `restore()` notify the loading slice once; when a `cancel()` starts, `isValidating` and `isSubmitting` of the work it supersedes go off at once; a `restore()` with a payload the wizard refuses leaves the flags of the work in flight alone.

  **One precedence for how an operation ended.** Superseded first, then outdated (the data changed), then vetoed: a plugin that says no after the data has changed did not veto a move that was dropped already. The outcome is internal for now and decides nothing a `Promise<void>` shows.

  **Migration**

  - An `onSubmit` that writes what it learned with `updateField()` returns it instead: `return { orderId: order.id }`.
  - Nothing for an `onSubmit` that returns something by accident (`(data) => api.save(data)`): only a value made by `patchData()` is a patch, and anything else it returns is ignored, a plain object too, as in 1.x.
  - Type your definitions (`createWizard<MyData>(...)`). `WizardDefinition<T>` and `WizardStepDefinition<T>` are invariant in `T`: a definition typed for `WizardData` is not assignable where one for your data type is expected, and `new WizardMachine(definition, ctx, data)` takes its data type from the definition.
  - Start over from the `onComplete` event, not from an `onStateChange` that sees `isCompleted`: a listener that ends the session is the last one told, and `onComplete` is the last recipient of a completion.
  - Read what was sent from the payload of `onComplete`, not from the wizard's data, if inputs can be edited while the completion handler runs.
  - Read `getNextStepId()` / `getAvailableSteps()` / `canNavigateToStep()` before you destroy a wizard, not after.
  - Do not rely on the summary of a `validateAll()` that a `reset()` overtook, or on `onError` for a request whose data was edited while it was on its way: report that from the hook.

  See [Migrating to 2.0](https://wizardkit.dev/guide/migrating-to-v2#reset-cancel-and-destroy).

- 1dd118b: Validators keep every message, a failing guard no longer makes `validateAll()` reject, the state says when the first step is still being entered, and the context helper types are wizard contexts.

  **Several messages under one key are kept.** `combineValidators` merged with `Object.assign`, so of two errors under one key (two form-level rules made with `createValidator(predicate, message)`, which both use `"general"`) the user saw the last one. `createStandardSchemaValidator` kept the last issue of a field, and of a nested object. Both now join the messages under one key with `"; "`: in the order of the validators for `combineValidators` (not the order they answered in), in the order the schema reported the issues for the schema validator; a message that is already there for the key is not repeated. The default key of a schema issue stays the first segment of its path (Zod keys and Valibot `{ key }` segments alike), and an issue without a path goes under `"general"`. `requiredFields(…, { defaultMessage })` replaces every `{field}` of the template, not only the first.

  **`mapIssueToField` decides alone.** A `mapIssueToField` that returns `undefined` (or `""`) files the issue under `"general"`; in 1.x it fell back to the first path segment. The API reference documents the default mapping, the joining, `formatMessage`, and a `mapIssueToField` that works with Valibot paths (the one it showed put every Valibot issue under `"[object Object]"`).

  **`validateAll()` resolves when an `enabled` guard fails.** A guard that throws or rejects makes its step invalid with the guard's message under `errors._error`, as a validator that throws does: the validator of the step is not called, nothing reaches `onError` or a plugin, the summary resolves (on the machine and through a binding's `validateAll` action), and with `updateStatuses: true` the step is marked `"error"`. In 1.x the call rejected and wrote nothing. It still rejects when the context's `signal` was already aborted.

  **`isEntering`.** `WizardState.isEntering` (`snapshot.isEntering`) and `isEntering` in every binding's loading slice (`LoadingState` of `@wizardkit/state`, React `loading.isEntering` / `useWizardLoading()`, Vue `loading.isEntering`, Svelte `$wizard.isEntering` and the runes getter, Solid `wizard.isEntering`) are `true` while the step a session starts on is being entered: after the machine is built, after `reset()` and after the reset of a `cancel()`, until that step's `onEnter` (and the load of a lazy first step, and the refresh of function guards) has settled. The state change that ends the entry says `false`, also when the entry failed; an entry that fails now emits that state change before its error is reported. An entry with nothing to wait for never turns the flag on. It is a flag, not a lock: nothing is refused while it is on, and `isBusy` stays `false`. A `restore()` during the entry drops it — the `onEnter` that was called runs to its end, `onStepEnter` is not fired for it, a failure it ends with is not reported, the restored step is not entered — and the restore's one state change says `isEntering: false`. It is `false` on a destroyed machine and is never serialized. `trackLoading()` and `setLoadingState()` do not accept it.

  **Context helper types.** `RouterContext`, `LoggerContext` and `ApiContext` are object type aliases now, so a value of one of them (or of an intersection of them) is accepted as a `WizardContext`; in 1.x they were interfaces without the index signature and refused (TS2345). `RouterContext["router"]`'s `navigate` and `back` may return a promise (`SyncOrAsync<void>`). The API reference lists the members of the source, and the JSDoc of `WizardData` shows a type alias (an interface must extend `Record<string, unknown>`).

  **Docs.** The Solid quick start uses one primary button, disabled only while navigating and labelled from `wizard.isLastStep`: its Next button was disabled on `canGoNext`, which is `false` on a step whose end is only found asynchronously, so the wizard could not be finished.

  **Migration.** Expect `"first; second"` where a key held one message. Make a `mapIssueToField` that returned `undefined` for "use the default" return the default itself. Drop a `catch` around `validateAll()` for a broken guard and read `errors._error`. Add `isEntering` to `WizardState` / `LoadingState` object literals and to tests that compare a whole loading slice. A module augmentation of a context helper interface no longer merges: intersect your own type. See "Validators, readiness and types" in the migration guide.

### Patch Changes

- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [3890741]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
- Updated dependencies [1dd118b]
  - @wizardkit/core@2.0.0-next.0
  - @wizardkit/state@2.0.0-next.0

## 1.13.2

### Patch Changes

- Updated dependencies [a74fbff]
  - @wizardkit/core@1.13.2
  - @wizardkit/state@1.13.2

## 1.13.1

### Patch Changes

- b5712aa: Point the `repository` and `bugs` links at the renamed GitHub repository, `gooonzick/wizardkit`.
- Updated dependencies [b5712aa]
  - @wizardkit/core@1.13.1
  - @wizardkit/state@1.13.1

## 1.13.0

### Minor Changes

- c2e9d1f: Support React 18: the peer range is now `^18.0.0 || ^19.0.0` (was `^19.2.7`). The binding only uses APIs available since React 18 (`useSyncExternalStore`, context, the automatic JSX runtime). One development-only difference: under React 18 `<StrictMode>` the wizard machine created by the discarded first mount render is never destroyed, so each plugin's `onInit` runs one extra time without a matching `destroy()`. Production builds and React 19 are not affected; the built-in plugins are idempotent on `onInit`.
- c2e9d1f: Rename the packages from `@gooonzick/wizard-*` to `@wizardkit/*`. The API is unchanged: replace the package names in `package.json` and in imports (`@gooonzick/wizard-core` becomes `@wizardkit/core`, `@gooonzick/wizard-react` becomes `@wizardkit/react`, and so on; subpaths such as `/plugins` and `/runes` keep their names). The documentation moved to https://wizardkit.dev.

### Patch Changes

- Updated dependencies [c2e9d1f]
- Updated dependencies [c2e9d1f]
  - @wizardkit/core@1.13.0
  - @wizardkit/state@1.13.0

## 1.12.0

### Minor Changes

- f162a12: Add lazy steps (WIZ-013). A step can load its implementation — `validate`, `onEnter`, `onLeave`, `onSubmit` — on first use via `load: () => import("./step")` or `StepBuilder.lazy()`, while its transitions, `enabled` guard and `meta` stay eager (so progress, `isLastStep` and disabled-step skipping never wait for a load). Loads are cached per machine, shared between concurrent callers and retried after a failure. A loaded implementation's hooks must be functions (a non-function hook is a load error), and an object `default` export wins over named exports. A hook defined on both the skeleton and the loaded implementation is composed, not replaced: `validate` runs through `combineValidators(skeleton, loaded)` (both must pass, errors merged) and `onEnter` / `onLeave` / `onSubmit` run the skeleton's hook first, then the loaded one — so `.required("passport").lazy(...)` keeps its required check.

  - `WizardState.isLoadingStep` is `true` while the current or target step loads; `@gooonzick/wizard-state` mirrors it into the loading slice (`TrackedLoadingFlag` keeps `trackLoading("isLoadingStep")` a type error), and React, Vue, Svelte (stores + runes) and Solid expose it next to `isNavigating`.
  - `machine.preloadStep(stepId)` / `actions.preloadStep(stepId)` prefetch a step without navigating. The machine's promise belongs to the caller (it rejects on failure and is not reported through `onError`), so fire-and-forget calls on the machine need `.catch(() => {})`; the bindings' `actions.preloadStep` never rejects (failures are reported by the navigation that needs the step), so it is safe in hover/focus handlers. When a background `preloadStep()` / `validateAll()` loads the **current** step, the machine emits one `onStateChange` so bindings refresh `currentStep`.
  - A failed load rejects the navigation / `submit()` with the new `WizardStepLoadError` (`validate()` resolves invalid instead) and leaves the wizard on the current step. Its message is `Failed to load step "<id>": <cause message>` (native `cause` is the original error). Each failed attempt is reported once, even when several operations await it.
  - Leaving a step whose own chunk failed is not blocked: the current step's load is best-effort (for its `onLeave`), only a failing target load blocks. A failed lazy initial step replays its `onEnter` / `onStepEnter` once, the next time it is used — validated by `validate()`, `canSubmit()`, or the validation in `goNext()` / `goTo()` / `submit()`. Lifecycle hooks of a step run only if the step was entered: leaving it without validation (`goPrevious()`, `goTo(id, { skipValidation: true })`) does not load it and skips its `onLeave` and `onStepLeave` (a skeleton `onLeave` on that step does not run in this case); the same applies while its first load is still in flight. An abort during an in-flight `validate()` no longer rejects it — the `AbortSignal` is checked only when a method is called. `validate()` validates the new current step when the user moved during its load, and `canSubmit()` loads a lazy current step in the background.
  - Fixed: `validateAll({ updateStatuses: true })` no longer writes step statuses if `reset()`, `cancel()`, `restore()` or `destroy()` happened while it was running. This also fixes the same race for non-lazy wizards with async validators.

  **Behaviour change:** load failures are reported through `onError` and plugin `onError` with the new `ErrorContext.phase` value `"load"` — plugins with an exhaustive `switch` on `phase` need a `"load"` case. `WizardState` gains the required `isLoadingStep` field, which also appears in `@gooonzick/wizard-state`'s `LoadingState` and the bindings' loading types (React/Vue `UseWizardLoading`, Svelte/Solid `WizardStoreLoading` and the flat wizard objects); code that hand-builds these objects (test fakes) must add it.

### Patch Changes

- Updated dependencies [f162a12]
- Updated dependencies [f162a12]
  - @gooonzick/wizard-state@1.12.0
  - @gooonzick/wizard-core@1.12.0

## 1.11.2

### Patch Changes

- 1d0b820: Docs: fix README snippets whose Next button was disabled on `!canGoNext`, which made the last step impossible to finish. The buttons now disable only while navigating and read "Finish" on the last step (`goNext()` completes the wizard there). The Vue granular-composable snippet also no longer reads `.value` on auto-unwrapped template refs.
  - @gooonzick/wizard-core@1.11.2
  - @gooonzick/wizard-state@1.11.2

## 1.11.1

### Patch Changes

- Updated dependencies [da188a9]
  - @gooonzick/wizard-state@1.11.1
  - @gooonzick/wizard-core@1.11.1

## 1.11.0

### Minor Changes

- d36dcd5: Fix a batch of correctness bugs found in a full-repo review, and move every binding onto shared wiring in `@gooonzick/wizard-state`.

  `@gooonzick/wizard-core`:

  - `goNext()`/`goTo()`/`submit()` now bail out when a `reset()`/`cancel()` superseded them while an async validator was pending. Previously the initial step's `onSubmit` could run, or an "error" status was written onto the freshly reset state.
  - `complete()` awaits `definition.onComplete` **before** marking the wizard completed. A throwing `onComplete` no longer leaves `isCompleted` stuck at `true` (retry works), and a `reset()` during `onComplete` suppresses the completion events. **Observable:** `definition.onComplete` now sees `isCompleted === false`.
  - `goPrevious()` skips history entries whose `enabled` guard is now false (throws with reason `"disabled"` when none is enabled). `getPreviousStepId()` now returns exactly what `goPrevious()` would navigate to (history-first, guard-aware), which also fixes `canGoPrevious` in every binding for wizards without explicit `previous` transitions.
  - `restore()` supersedes in-flight transitions and a pending initial `onEnter`, like `reset()`.
  - An in-place-mutating `updateData` updater now commits a new data reference, so bindings re-render.
  - A passing `validate()` clears an `"error"` step status; `goTo()`/`submit()` validation failures mark `"error"` like `goNext()`.
  - Leaving a `"completed"` step via back/goTo keeps it `"completed"` (progress no longer regresses).
  - Persistence plugin: `ready` is re-armed on re-init (StrictMode / remount with a hoisted plugin instance), and a superseded init's late load no longer releases write suppression. `ready` is now a getter — read it from the plugin object after the machine is created.
  - Plugin host: dispatch no longer skips plugins when one is removed mid-dispatch, and never invokes hooks on plugins that were already destroyed.
  - Steps disabled by a function `enabled` guard are now marked `"skipped"` (re-evaluated after every navigation and after the initial step entry), so they no longer count towards progress. A throwing guard leaves the status unchanged and is reported via `onError`.
  - A completed wizard now marks its final step `"completed"`, so `progress.percentage` reaches 100.
  - Completion order is now `definition.onComplete` → state change → plugin `onComplete` (dispatched synchronously) → `events.onComplete`. Unmounting inside `onComplete` no longer makes the analytics plugin report a drop-off for a completed wizard.
  - `StepBuilder.required()` accepts the options object its docs show (`required("email", { messages: { … } })`).

  `@gooonzick/wizard-state`:

  - Navigation state now refreshes on history-only changes (e.g. `clearHistory()`).
  - Errors thrown by guards/resolvers during navigation computation are reported via the new `onError` constructor option (`console.error` fallback) instead of being swallowed.
  - New `createMachineAndManager()` and `createWizardActions()` helpers shared by all bindings.
  - `isLastStep`/`canGoNext` are seeded synchronously from `snapshot.progress.isLastStep` (re-seeded on step change), so UIs no longer flash "Finish" on the first step before the async navigation compute resolves.

  Bindings (React, Vue, Svelte, Solid):

  - Loading flags are reference-counted in every binding: a double-clicked Next no longer clears `isNavigating` while the first navigation is still running. Vue's `loading` slice now reflects the manager's loading state.
  - `reset()` with no argument after `reset(data)` now resets to `data` (the machine's documented baseline), matching `cancel()`, instead of reverting to the original `initialData`.
  - Vue: `ref()`/`reactive()` values passed as `initialData` or to `setData`/`reset`/`restore`/`updateField`/`updateData` are deeply unwrapped instead of crashing with `DataCloneError`.
  - Vue: the user's `onStateChange` now also receives constructor-time emissions, and `reset()`/`restore()` failures reach `onError` one microtask later (still never thrown), matching the other bindings.

### Patch Changes

- Updated dependencies [d36dcd5]
  - @gooonzick/wizard-core@1.11.0
  - @gooonzick/wizard-state@1.11.0

## 1.10.0

### Minor Changes

- 5154f2e: Isolate `onStateChange` subscriber errors. A throwing `onStateChange` subscriber (a user callback or a framework binding's listener) is now reported through `onError` (and plugin `onError` with the new `ErrorContext.phase` value `"state"`) instead of throwing into the machine and rejecting the in-flight operation (`goNext()`, `updateField`, etc.), matching how `onDataChange` subscriber errors are already handled.

  **Behaviour change:** code that relied on `goNext()` rejecting when an `onStateChange` callback throws must read the error from `onError`; plugins with an exhaustive `switch` on `ErrorContext.phase` need a `"state"` case.

  Relatedly, a throwing `onStateChange` during `validate()` or first-step initialization is no longer misreported as a validation failure (phase `"validation"`, forcing `valid: false`) or a lifecycle error (phase `"lifecycle"`); it is reported with phase `"state"` and the validation result / initialization stands.

- 5154f2e: Add `WizardStateManager.trackLoading(flag, fn)`, a reference-counted way to toggle loading flags, and use it in `@gooonzick/wizard-solid` so overlapping or rejected operations (a double-clicked Next rejected as busy, concurrent `validate()`/`validateAll()`, `cancel()` mid-transition) no longer clear another operation's `isNavigating`/`isValidating`/`isSubmitting` early. `reset()`/`restore()`/`cancel()` still force all flags off.
- 5154f2e: Add `@gooonzick/wizard-solid` (WIZ-015): a Solid.js 1.x binding. `createWizard()` returns
  flat reactive getters (`wizard.currentStepId`, `wizard.canGoNext`, ...) backed by one signal
  per state-manager channel, refreshed atomically in a single `batch()`; slice getters;
  `actions`; `wizard.field(key)` two-way bindings routed through `machine.updateField`;
  `WizardProvider` / `useWizardContext` / `hasWizardContext`; and owner-aware teardown
  (`onCleanup` when created under a Solid owner). A `createEffect` that throws while the
  wizard updates its signals is reported to `onError` instead of breaking the transition.

  All packages are released together at the same fixed version.

### Patch Changes

- Updated dependencies [5154f2e]
- Updated dependencies [5154f2e]
- Updated dependencies [5154f2e]
  - @gooonzick/wizard-core@1.10.0
  - @gooonzick/wizard-state@1.10.0

## 1.9.0

### Minor Changes

- 7bdd065: Add `@gooonzick/wizard-svelte` (WIZ-014): a Svelte binding with two layers — a classic
  store API (`createWizardStore`, works on Svelte 4 and 5) on the main entry, and a Svelte 5
  runes API (`createWizard`) on the `@gooonzick/wizard-svelte/runes` subpath. Both expose the
  same flat reactive surface (`$wizard.currentStepId`, `$wizard.canGoNext`, ...), per-channel
  sub-stores/slices, `wizard.field(key)` two-way bindings routed through
  `machine.updateField`, context helpers, and manager-owned loading flags.

  All packages are released together at the same fixed version.

### Patch Changes

- bc9232a: Fix two binding bugs found while implementing WIZ-014's Svelte parity audit:

  - `@gooonzick/wizard-react`'s granular `useWizardActions().updateField` (from
    `use-wizard-granular.tsx`) went through `updateData` instead of calling
    `machine.updateField` directly, losing the WIZ-010 `Object.is` no-op guard and the
    authoritative `changedFields = [field]`. It now calls `machine.updateField` directly,
    matching `useWizard()`'s main hook, Vue, and Svelte. **Technically observable:** a
    same-value `updateField` through the granular hook no longer emits `onStateChange` (it
    already emitted no `onDataChange`).
  - `@gooonzick/wizard-react`'s `reset`/`restore` (`use-wizard.tsx` and
    `use-wizard-granular.tsx`) were fire-and-forget with no `.catch()`, so a malformed
    `restore()` payload (`WizardRestoreError`) became an unhandled promise rejection instead
    of reaching `onError`. `@gooonzick/wizard-vue`'s `reset`/`restore` had the same underlying
    gap, manifesting as an uncaught synchronous throw instead. Both now forward the error to
    `onError`, matching `@gooonzick/wizard-svelte`'s existing behavior.

    **Behavior change for Vue consumers:** `wizard.actions.restore(bad)` / `reset(bad)` no
    longer throw synchronously, so an existing
    `try { wizard.actions.restore(bad) } catch { ... }` will stop firing — there is no
    compile or runtime error, the catch block simply never runs. Read the failure from
    `onError` instead. Vue's `reset`/`restore` still call the machine directly and mirror
    the loading flags locally (they deliberately do not route through
    `manager.runReset`/`runRestore`); only error routing changed.

  All packages are released together at the same fixed version.

- Updated dependencies [bc9232a]
- Updated dependencies [7bdd065]
  - @gooonzick/wizard-core@1.9.0
  - @gooonzick/wizard-state@1.9.0

## 1.8.0

### Minor Changes

- 818d723: Add built-in `createPersistencePlugin` plus `localStorageAdapter` / `sessionStorageAdapter`
  (WIZ-006): auto-restores a stored snapshot on init, debounced auto-save on data changes and
  committed transitions, clear-on-complete/reset, flush-on-destroy, and an async-first
  `WizardPersistenceAdapter` contract. `WizardMachineReadonly` gains optional `serialize`,
  `restore` and `isBusy` members so plugins can drive persistence. Exported from the main
  barrel and the `/plugins` subpath alongside `createLoggingPlugin` and `createAnalyticsPlugin`.

  All packages are released together at the same fixed version.

### Patch Changes

- Updated dependencies [818d723]
  - @gooonzick/wizard-core@1.8.0
  - @gooonzick/wizard-state@1.8.0

## 1.7.0

### Minor Changes

- f2d0d21: Add built-in `createAnalyticsPlugin` (WIZ-016): auto-times steps, counts backtracks, records
  drop-off on destroy, fires `onStepView`/`onStepComplete`/`onWizardComplete`/`onDropOff`/
  `onBacktrack` callbacks, and exposes `getReport()`. Exported from the main barrel and the
  `/plugins` subpath alongside `createLoggingPlugin`.

  All packages are released together at the same fixed version.

### Patch Changes

- Updated dependencies [f2d0d21]
  - @gooonzick/wizard-core@1.7.0
  - @gooonzick/wizard-state@1.7.0

## 1.6.0

### Minor Changes

- a4bec60: Add `onDataChange` event, `watchField(field, cb)` method, and the `onDataChange` plugin hook (WIZ-010). Fired on data mutations (updateField/updateData/setData) with shallow-diffed `changedFields`; not fired on reset/restore. Plugin hook payloads are DeepReadonly; subscriber errors are isolated and routed to onError (phase "data").

### Patch Changes

- Updated dependencies [a4bec60]
  - @gooonzick/wizard-core@1.6.0
  - @gooonzick/wizard-state@1.6.0

## 1.5.1

### Patch Changes

- 3a351f5: Binding fixes and API parity:

  - Externalize `@gooonzick/wizard-state` in the react/vue builds so consumers share a single `WizardStateManager` identity (previously the class was inlined, breaking `instanceof` across the package boundary). `@gooonzick/wizard-state` is now a genuine runtime import (already a declared dependency).
  - React: fix a StrictMode/concurrent-render leak where the wizard machine could be constructed in the render/initializer path and orphaned. The machine is now created via a ref-guarded lazy init with effect-owned teardown.
  - React: add `useWizardField` for parity with Vue. Returns a `[value, setValue]` tuple (provider and direct-`useWizard()` call styles).
  - Align the root export surface between react and vue: both now re-export `LoadingState`, `NavigationState`, `StateSnapshot`, `SubscriptionChannel`, `ValidationState`, and `WizardStateManager`.
  - Add `"sideEffects": false` to both packages for better consumer tree-shaking.

- e5b94bc: Remove the orphaned, non-functional UMD build (`dist/index.umd.cjs`). It was never referenced by package.json exports and its globals mapping (wizard-core/wizard-state/jsx-runtime as browser globals) could not work standalone. The package is now ESM-only, consistent with the other packages.
- Updated dependencies [4badcb0]
- Updated dependencies [4badcb0]
  - @gooonzick/wizard-core@1.5.1
  - @gooonzick/wizard-state@1.5.1

## 1.5.0

### Minor Changes

- e62eb60: feat: add a plugin system (WIZ-007)

  Add runtime plugins to `WizardMachine` with global hooks: `onInit`,
  `beforeTransition` (veto-capable), `afterTransition`, `onError`, `onComplete`,
  `onReset`, and `destroy`. Register plugins via the new constructor `plugins`
  argument or `machine.use(plugin)` (chainable; `removePlugin(name)` and
  `machine.destroy()` for teardown in reverse order).
  - A new `PluginHost` owns plugin dispatch; `beforeTransition` is awaited
    sequentially and can veto a transition by returning `false` (silent no-op —
    `goTo` still returns `Promise<void>`). Post-transition/lifecycle hooks are
    isolated: a throw routes to `onError` without stopping other plugins.
  - Hook payloads are typed `DeepReadonly<T>` (compile-time immutability; no
    runtime clones).
  - Ships a reference `createLoggingPlugin`, exported from
    `@gooonzick/wizard-core` and the new `@gooonzick/wizard-core/plugins` subpath.
  - React (`useWizard`/`WizardProvider`) and Vue (`useWizard`) gain a `plugins`
    option and tear plugins down on unmount / scope dispose via the new
    `WizardStateManager.destroy()`.

  `onDataChange` is intentionally deferred to WIZ-010 (will be added without a
  breaking change). Built-in analytics/auto-save plugins remain future work.

  All navigation (`goNext`, `goTo`, `goPrevious`, `goBack`) now defers its step-history and step-status mutations until after `beforeTransition`, so a vetoed transition leaves step history, the current step, and step statuses completely unchanged. As part of unifying this path, `goBack(n)` now marks the departing step `"visited"`, matching `goPrevious` (previously `goBack` did not). React teardown is also hardened against React StrictMode's mount→unmount→remount probe: a manager destroyed by the probe is transparently recreated (with the same plugins) on remount.

- c82bd9e: feat: add validateAll for validating every step at once (WIZ-008)

  Add `WizardMachine.validateAll(options?)` which runs the validator of every
  **enabled** step and returns a structured `ValidationSummary` (per-step results
  plus `valid`, `firstInvalidStepId`, and `invalidStepIds` in definition order).
  Useful on a final "Review/Summary" step to show which earlier steps still have
  errors and to jump straight to the first invalid one.
  - Dry-run by default: it does NOT mutate `stepStatuses`, `isValid`, or
    `validationErrors`, fires no `onValidation`/`onStateChange`, and is fully
    isolated from the plugin system (a thrown validator is caught and reported as
    `{ _error: <message> }` on that step, without dispatching `onError`).
  - Steps without a validator count as valid; disabled steps (static `false` or a
    guard resolving to false) are skipped entirely.
  - With `updateStatuses: true`, invalid steps are marked `"error"` in a single
    state write that emits exactly one `onStateChange`.
  - Exposed on the `actions` slice of the React and Vue hooks
    (`actions.validateAll(...)`); toggles `isValidating` for the duration.
  - New exported types: `ValidationSummary` and `StepValidationSummary`.

### Patch Changes

- Updated dependencies [e62eb60]
- Updated dependencies [c82bd9e]
  - @gooonzick/wizard-core@1.5.0
  - @gooonzick/wizard-state@1.5.0

## 1.4.0

### Minor Changes

- 39c6e9c: feat: implement Progress API for wizard state tracking
- 8509af5: feat: add state persistence and harden the progress/reset/cancel APIs

  Add state persistence to `WizardMachine` via `serialize(): WizardSerializedState<T>`
  and `restore(state)`, surfaced through the React and Vue bindings. `WizardSerializedState`,
  `WizardProgress`, and `WizardRestoreError` are now re-exported from
  `@gooonzick/wizard-react` and `@gooonzick/wizard-vue`.

  Correctness improvements to the progress/reset/cancel/restore behavior:
  - `cancel()` now always resets to the initial state, even when an `onCancel`
    handler throws.
  - `reset()`/`cancel()` no longer corrupt an in-flight async transition (they
    abort the superseded transition instead of letting it write stale state).
  - Navigating backward keeps a step's `"completed"` status, so progress no
    longer regresses.
  - `restore()` validates the serialized `data`, preserves serialized step
    statuses, aligns `canGoBack` with the first-step rule, and re-validates the
    restored step.
  - `reset()` emits a follow-up state change once the initial step's async
    `onEnter` resolves.
  - `progress.isFirstStep`/`isLastStep` now use the navigation-graph definition
    (consistent across core, the state manager, React, and Vue);
    `progress.currentStepIndex` is `-1` when the current step is skipped.
  - Snapshots are frozen to prevent accidental mutation of machine state, and
    computed progress / `getSnapshot()` are memoized for stable references.

- 1f8a07a: feat: add cancel functionality

### Patch Changes

- Updated dependencies [39c6e9c]
- Updated dependencies [8509af5]
- Updated dependencies [1f8a07a]
  - @gooonzick/wizard-state@1.4.0
  - @gooonzick/wizard-core@1.4.0

## 1.3.0

### Minor Changes

- bca0f5b: feat: add steps status tracking

### Patch Changes

- Updated dependencies [bca0f5b]
  - @gooonzick/wizard-state@1.3.0
  - @gooonzick/wizard-core@1.3.0

## 1.2.0

### Minor Changes

- 40c1331: feat: add arbitrary navigation

### Patch Changes

- Updated dependencies [40c1331]
  - @gooonzick/wizard-core@1.2.0
  - @gooonzick/wizard-state@1.2.0

## 1.1.0

### Minor Changes

- eea4412: feat: add history navigation to wizard

### Patch Changes

- Updated dependencies [eea4412]
  - @gooonzick/wizard-state@1.1.0
  - @gooonzick/wizard-core@1.1.0

## 1.0.2

### Patch Changes

- 9cb311e: typescript fixes
- Updated dependencies [9cb311e]
  - @gooonzick/wizard-core@1.0.2
  - @gooonzick/wizard-state@1.0.2

## 1.0.1

### Patch Changes

- 30ad8e0: add useWizardField composable for v-model bindings
- Updated dependencies [30ad8e0]
  - @gooonzick/wizard-core@1.0.1
  - @gooonzick/wizard-state@1.0.1

## 1.0.0

### Major Changes

- 889d804: version 1 release

### Patch Changes

- Updated dependencies [889d804]
  - @gooonzick/wizard-core@1.0.0
  - @gooonzick/wizard-state@1.0.0
