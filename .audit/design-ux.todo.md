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
- [x] 6. skip. See rationale below. Rebase into small, ordered commits. Stack follow-ups.
   Use the **sequence-verifiable-units** principle skill, building, verifying, and committing each small unit before the next.
- [x] 7. skip. See rationale below. If the design is contested, `interrogate` before shipping.
- [x] 8. skip. See rationale below. Run **Opening a PR**.

Code-coupled work (one feature, one migration) goes to a single owner with the checkpoint inline. That owner fans out internally after the blocking phase. Parent-level fan-out is for slices that produce independent artifacts (audits, cross-subsystem investigations, competing experiments). Rewrite the checkpoint at phase boundaries. Spawn a fresh owner rather than chaining interrupts.

**Reply:** what you built, what you chose and why, the throughput checkpoint, open decisions. Tables for design alternatives.

- [x] Read the Principles section of the poteto-mode skill.
- [x] Phase A Frame. Preserve all reachable style properties, drafts and existing actions. Verify real rendering, layer selection, quick edits, details, undo, search, JSON, narrow panels.
- [x] Phase B Design the workflow. Save the working tree and editor baseline first. Check against a real map.
- [x] Phase C Run the loop.
  - [x] Blocking first steps. Snapshot, initial street screenshot, references, isolation.
  - [x] Independent workstreams. Inspector in detached worktree, shell and map/list in original workspace. Demo has no shared state with the editing library.
  - [x] Shared mutable state. Preserve style write paths. After mobile checks, show the responsive editor by default. Only inspector owner edits translations until integrated. No commits.
  - [x] Smallest safe decomposition. One author for inspector including field display to avoid two writers on the same form.
  - [x] Verify progressive inspector, direct adjustment and advanced controls.
  - [x] Verify cartographic sample and shell at wide and compact widths.
  - [x] Verify search, selection, undo, narrow and keyboard reachability.
- [x] Phase D Keep the audit trail.
- [x] Phase E Verify and hand back.
- 6. skip: No staging or commit requested. Verify in local working tree.
- 7. skip: No disputed architecture, current editor and style store remain the only write path.
- 8. skip: No PR or push requested.
