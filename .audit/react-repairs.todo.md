# React review F01–F28
- [x] Read the Principles section of the poteto-mode skill.


Open a todolist whose first item is to read the Principles section of the **poteto-mode** skill. Then add the phases below as todos.

- [x] Phase A: Frame

Ground first, then commit. Don't start the run until you can state:

- The definition of done as a falsifiable predicate (the **prove-it-works** principle skill).
- Scope, quantified: rough units and effort, plus the blockers grounding surfaced.
- Each external gate later units depend on, such as a soak or a sign-off. One you park becomes a unit with an owner and a local stand-in, not a note.
- The rigor level, biased high. One-way doors and high blast radius get more. Reversible low-stakes steps get less. Rigor is gates and artifacts, not "try harder".

Present the framing and tradeoffs before committing to a long run. Reversible work proceeds (the **never-block-on-the-human** principle skill), but a multi-hour run earns one checkpoint.

- [x] Phase B: Design the workflow

Decompose into atomic, independently-landable units. Sequence riskiest-unknown-first. Scaffold and verification come before features (the **foundational-thinking** principle skill).

- Build the verification harness before the work, with the baseline captured from the pre-change state, so the check reads as "old value vs new value".
- A gate counts only once its first run shows what it bound to, how many items ran against how many were expected, each step's own exit code, and a planted failure turning it red.
- For one-way-door design decisions, run the **architect** skill (it runs **arena**). Skip it for mechanical work whose shape is already concrete. A second arena over a settled design is over-engineering (the **laziness-protocol** principle skill).
- Decide what fans out. Parallelize only across seams, and give each worker its own worktree or branch (the **separate-before-serializing-shared-state** principle skill). Don't over-fan. Pick each subagent's reasoning level for the job, per the Subagents section of the **poteto-mode** skill.
- List the runtime resources workers share, such as a store, a virtualenv, or a test database. Separate each per worker before adding a lock, and size fan-out and landing batches by the slowest exclusive gate left.
- Write the designed phase list down. That list is what the human reviews.

Then execute the design. Add its steps to the todolist as concrete items between the Phase C and Phase D entries. Run each under the Phase C loop discipline, and weave the Phase D log through them, a row as each step lands, rather than saving the whole trail for the end.

- [x] Phase C: Run the loop

Each unit is an experiment. State the hypothesis, make the smallest change, measure against the predicate on the real artifact, keep it if it advanced, revert it if it didn't. Apply the **sequence-verifiable-units** principle skill, verifying each unit before starting the next instead of batching checks at the end.

- Verify by inspecting the artifact, never a self-report. When something passes too easily, suspect the observation method before the system.
- Pair delegated work with a judge. If a worker games the gate, reset and harden the contract. If the gate itself is wrong, fix the gate in its own change rather than routing around it.
- When a gate stops a second time on a shape the human already ruled on, ask once for the class rule and a control that proves membership. Then make the gate compare at the level the rulings use, and keep the stricter comparison as a diagnostic.
- A verdict is VERIFIED, NOT VERIFIED, or INCONCLUSIVE. Inconclusive is not a pass. Don't hide a negative.

- [x] F02/F03/F06，验证重排、删除、复制、重命名和拒绝结构损坏的样式。
- [x] F07/F21/F22，验证损坏草稿可取回、失败写入和无效推送均不误报保存。
- [x] F05，验证一次拖动只提交一次，取消无提交，撤销和重做可恢复。
- [x] 重新验证表单、资源、两种渲染器合并后的行为以及 F28 默认测试运行。
- [x] F23，比较同一工作树修复前后静态依赖及 gzip 体积，核对延迟加载入口。
- [x] 验收条件为 28 项均有检查记录，默认与扩展测试、类型、构建、代码检查通过，独立预览复测高风险交互。桌面后端用模拟响应，远程 CI 不在本地结论内。
- skip: 现有工作区包含用户改动，未授权提交、发布或变更外部服务。

- [x] Phase D: Keep the audit trail

Log the run via the **show-me-your-work** skill. figure-it-out's work is usually ambitious enough to commit the trail so the reviewer can read it in the PR. The trail plus the diff is what lets the human come back and trust the work.

- [x] Phase E: Verify and hand back

Check the whole against the Phase A predicate on the real product, not just the harness. Encode any recurring correction as a gate, a lint rule, a check, or a script (the **encode-lessons-in-structure** principle skill).

**Reply:** the playbook you designed, the rigor level and why, the decision-trail path, what's verified against the predicate, and what's still open.

- [x] Frame
- [x] Fan out
- [x] Aggregate
- [x] Report
- [x] F01
- [x] F02
- [x] F03
- [x] F04
- [x] F05
- [x] F06
- [x] F07
- [x] F08
- [x] F09
- [x] F10
- [x] F11
- [x] F12
- [x] F13
- [x] F14
- [x] F15
- [x] F16
- [x] F17
- [x] F18
- [x] F19
- [x] F20
- [x] F21
- [x] F22
- [x] F23
- [x] F24
- [x] F25
- [x] F26
- [x] F27
- [x] F28
