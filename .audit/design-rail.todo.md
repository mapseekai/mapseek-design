### Feature

**You own the design. Plan, review, verify.** Delegate implementation. Stay in the lead.

- [x] 1. Trace the affected subsystem.
- [x] 2. `architect` for the shape.
- [x] 3. Write the throughput checkpoint as four todo items. A dimension that genuinely does not apply (single file, no fan-out) keeps its item with `n/a: <reason>` rather than being dropped:
   - [x] **Blocking first steps.** Gates run before fan-out.
   - [x] **Independent workstreams.** Disjoint files, services, or layers parallelize. Shared writes serialize.
   - [x] **Shared mutable state.** Default to splitting the target (the **separate-before-serializing-shared-state** principle skill). Serialize only for real invariants.
   - [x] **Smallest safe decomposition.** If one worker is best, name why.
- [x] 4. Delegate code-writing to a subagent using your configured feature model (default in poteto-mode's Models section) with a specific scope (file paths, named data shape and its organizing structure per **principle-model-the-domain**, a state machine over scattered booleans, a table/registry over branching, a typed model over repeated shape assumptions, chosen before the delegate writes logic, and success criteria). Pick each subagent's reasoning level for the job, per the Subagents section. When the implementation admits multiple valid shapes (error handling, abstraction layer, test structure), delegate via the **arena** skill instead so the runners surface the alternatives and the cross-judge guards the pick. Mandatory: no skip-with-reason escape, and Laziness Protocol does not override it (the gain is review separation, not lines saved). A subagent forbidden to spawn satisfies this by owning the diff directly with the same review separation. No "standing by" reply that waits on a nested agent. **Give every file-writing delegate its own worktree** (spawn it with `isolation: "worktree"`, or hand it an exclusive branch), and do not write files or run a suite in a worktree a delegate still holds. On Claude Code, `isolation: "worktree"` branches from the remote default branch unless the `worktree.baseRef` setting is `"head"`. When the delegate builds on commits the default branch lacks, commit them, create its worktree with `git worktree add <path> -b <delegate-branch> HEAD`, and name that base commit in the brief. Fencing a file in the brief's prose is not a lock (**principle-separate-before-serializing-shared-state**). Surgical edits, re-ground against the source for upstream-derived files. Port shared-primitive improvements to all consumers and verify each. Commit liberally.
- [x] 5. Verify on the matching surface. "Inconclusive" or wrong-surface is not a pass. Flag it.
- [x] 6. Rebase into small, ordered commits. Stack follow-ups.
   Use the **sequence-verifiable-units** principle skill, building, verifying, and committing each small unit before the next.
- [x] 7. If the design is contested, `interrogate` before shipping.
- [x] 8. Run **Opening a PR**.

Code-coupled work (one feature, one migration) goes to a single owner with the checkpoint inline. That owner fans out internally after the blocking phase. Parent-level fan-out is for slices that produce independent artifacts (audits, cross-subsystem investigations, competing experiments). Rewrite the checkpoint at phase boundaries. Spawn a fresh owner rather than chaining interrupts.

**Reply:** what you built, what you chose and why, the throughput checkpoint, open decisions. Tables for design alternatives.

- [x] Blocking first steps. Record working tree baseline, trace activeSideView, selection, thumbnail and glyph consumers, inspect upstream risk. Match /Users/zhang/.codex/worktrees/design-resources-1212/mapseek-design to the baseline.
- [x] Independent workstreams. One isolated writer splits the three panels and their tests. Lead owns the navigation contract, responsive placement and integration checks.
- [x] Shared mutable state. Reuse the single AppSideView union with sources, fonts and icons and the existing selectedLayerIndex for the inspector. Each dedicated panel takes the same mapStyle and onStyleChanged props. Remove the second nested tab state. Leave resource metadata, style writes and undo with App. Keep settings and code semantics.
- [x] Smallest safe decomposition. One resource writer keeps style URL input, sprites and data source editing consistent. Navigation owns which panel is active. Tests and verification use isolated pages.
- 6. skip: No staging, committing or rebasing authorized.
- 7. skip: No contested design. The requested placement and three entry points fit the existing side view.
- 8. skip: No remote changes requested.
