# LifeOS Command Shortcuts Reference (AGY Port)

Complete specification of all 34 LifeOS command shortcuts ported from Daniel Miessler's `danielmiessler/LifeOS` (`install/commands/*.md`) to Antigravity (AGY).

> **Path conventions in AGY:**
> - Plugin root: `$PLUGIN_ROOT` (typically `~/.gemini/config/plugins/lifeos`)
> - Skills directory: `$PLUGIN_ROOT/skills/<kebab-case-skill>/`
> - LifeOS tools: `$PLUGIN_ROOT/LIFEOS/TOOLS/`
> - User config/state: `~/.config/LIFEOS/USER/` (or `$LIFEOS_USER_DIR`)

---

## `c` — Continue working
- **Arguments:** `[optional: which piece of work to continue]`
- **Routes to:** Session control (inline)
- **Behavior:** Resume the work in flight from where it stopped based on live state (ISA frontmatter/criteria, `git status`, task outputs), never from memory alone. Do not re-ask, re-plan, or summarize prior turns. Keep going until done or genuinely blocked on a user decision or gate. With arguments, continue that specific piece of work; with nothing in flight, say so in one line. Never bypasses a gate or approves a pending question.

## `context-search` — Search prior work
- **Arguments:** `[topic]`
- **Routes to:** Skill `cortex` (`skills/cortex/SKILL.md`) — **Recall** intent
- **Behavior:** Search prior sessions, ISAs, and conversations by topic or date phrase to ground a request in past work or recall context standalone. Alias of `cs`.

## `cs` — Context search (short alias)
- **Arguments:** `[topic]`
- **Routes to:** Skill `cortex` (`skills/cortex/SKILL.md`) — **Recall** intent
- **Behavior:** Thin invoker for the `cortex` skill's recall intent on the supplied topic or date phrase.

## `cv` — Capability video
- **Arguments:** `[optional: the capability to announce]`
- **Routes to:** Skill `hyper-frames` (`skills/hyper-frames/SKILL.md`) — **CapabilityVideo** intent
- **Behavior:** Produce a 15-30s narrated announcement film for a newly built capability over a music bed using the release-film pipeline. Bare `cv` films what the current conversation just built.

## `discuss` — ISA alignment conversation
- **Arguments:** `<topic | isa-path-or-slug> [discover|align|deepen] [quick|full|deep]`
- **Routes to:** Skill `isa` (`skills/isa/SKILL.md`, `skills/isa/Intents/Discuss.md`) — **Discuss** intent
- **Behavior:** Standing alignment conversation for an ISA: draws a half-formed idea into shape (`discover`), realigns an existing ISA (`align`), or fills thin sections (`deepen`) at `quick`, `full`, or `deep` depth, with a recommended answer first and at least one challenge question. If arguments are empty, run `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/IsaAlign.ts" status` on the active ISA; with no ISA in flight, ask what idea, plan, or decision to discuss. Checkpoints rounds via `IsaAlign.ts checkpoint`.

## `ea` — Extract alpha
- **Arguments:** `[count] <url | youtube | file | text | "this">`
- **Routes to:** Skill `extract-wisdom` (`skills/extract-wisdom/SKILL.md`) — **Alpha** intent
- **Behavior:** Extract the N highest-alpha, net-new ideas as short ranked bullets (default N = 24; optional leading number sets N, e.g. `ea 8 <url>`). Empty argument or `"this"` / `"that"` extracts from the most recent source in context.

## `ef` — Explain fundamentals
- **Arguments:** `[area] [short|deep]`
- **Routes to:** Skill `explain` (`skills/explain/SKILL.md`, `skills/explain/Intents/ExplainFundamentals.md`) — **ExplainFundamentals** intent
- **Behavior:** Deliver a deep, current explanation of the fundamentals of a project, work area, or piece of infrastructure read fresh from live sources. Empty argument defaults to the current conversation's work area.

## `er` — Errata ledger
- **Arguments:** `[bug:|feature:|praise:] <what went wrong> | review | triage`
- **Routes to:** Skill `errata` (`skills/errata/SKILL.md`)
- **Behavior:** File feedback about LifeOS or managed apps into the Errata complaint ledger. Bare text defaults to a complaint; prefix with `bug:`, `feature:`, or `praise:` to set kind; `review` lists recent entries; `triage` runs enrichment and triage.

## `ew` — Extract wisdom
- **Arguments:** `[instant|fast|basic|full|comprehensive] <url | youtube | file | text | "this">`
- **Routes to:** Skill `extract-wisdom` (`skills/extract-wisdom/SKILL.md`) — **Extract** intent
- **Behavior:** Content-adaptive wisdom extraction with contrarian takes and quotes. Optional depth keyword sets level (`full` by default). Empty argument or `"this"` / `"that"` extracts from the most recent source in context.

## `f` — Fast mode toggle (session-only)
- **Arguments:** `[on|off]`
- **Routes to:** Session control (inline)
- **Behavior:** Toggle fast mode for the current session only (`f` / `f on` turns on, `f off` turns off). Never persist a fast-mode setting into global settings files. Note that `ff` and `fff` remain parallelism levels 2 and 3 (see `p`), while a single `f` is strictly the fast-mode toggle. In AGY, inform the user in one line about toggling fast/lighter model mode for the session if not handled automatically by a harness hook.

## `feedback` — Send LifeOS feedback
- **Arguments:** `[bug:|feature:|praise:] <what happened>`
- **Routes to:** Skill `errata` (`skills/errata/SKILL.md`) — **Send** intent
- **Behavior:** Records feedback locally, drafts a clean GitHub issue with private details stripped, and files it under the user's own `gh` account only after explicit approval of the exact text.

## `ha` — Harvest (short alias)
- **Arguments:** `<url | youtube link | file path | text>`
- **Routes to:** Skill `harvest` (`skills/harvest/SKILL.md`) — **Mine** intent
- **Behavior:** Alias for `harvest`. Mine one input for anything worth adopting into LifeOS, return a ranked report (adoption stays report-only), and always ingest the content into the Knowledge Archive as the final step.

## `harvest` — Mine content & ingest
- **Arguments:** `<url | youtube link | file path | text>`
- **Routes to:** Skill `harvest` (`skills/harvest/SKILL.md`) — **Mine** intent
- **Behavior:** Full form of `ha`. Mines a single source for LifeOS adoption ideas, produces a ranked report without auto-applying system changes, and ingests the source into the Knowledge Archive.

## `ic` — Full-system integrity check
- **Arguments:** `[--deep] [--verbose] [--json] [--quiet] [--section <name>] [--no-stamp] [--serial] [--since-tag] [--run-id <id>] [--no-ud]`
- **Routes to:** CLI tool `$PLUGIN_ROOT/LIFEOS/TOOLS/IntegrityCheck.ts`
- **Behavior:** Runs concurrent deterministic integrity checks across file references, version anchors, hook wiring, skills, intents, retired tokens, gate counts, and frontmatter:
  ```bash
  bun "$PLUGIN_ROOT/LIFEOS/TOOLS/IntegrityCheck.ts" $ARGUMENTS  # omit --no-ud when invoking the script directly
  ```
  - Exit codes: `0` clean, `1` blocking, `2` scan error (blocks like `1`).
  - Writes `last-run.json` and `runs.jsonl` (and `last-pass.json` when clean) unless `--no-stamp` or `--section` is passed.
  - Report opens with a change window plus focused contextual review of top churned areas.
  - Unless `--section` or `--no-ud` is passed, follow with documentation update using the findings. With `--deep`, follow with the release skill's deep integrity sweep if installed.

## `isdown` — Check site reachability
- **Arguments:** `<domain-or-url> [--deep] [--json]`
- **Routes to:** CLI tool `$PLUGIN_ROOT/LIFEOS/TOOLS/IsDown.ts`
- **Behavior:** Local probe + downforeveryoneorjustme API, plus optional `--deep` 7-node worldwide sweep via check-host.net:
  ```bash
  bun "$PLUGIN_ROOT/LIFEOS/TOOLS/IsDown.ts" $ARGUMENTS
  ```
  - Exit codes: `0` up everywhere, `1` down for everyone, `2` down just for you, `3` probe error.
  - On `just-you`, suggest local checks (DNS cache, VPN, hosts file, router). On `--deep`, include the per-node table.

## `lu` — LifeOS upgrade
- **Arguments:** `[url or topic]`
- **Routes to:** Skill `upgrade` (`skills/upgrade/SKILL.md`)
- **Behavior:** Extract system improvements from content, monitor external sources, and scan bookmarks for LifeOS upgrade opportunities.

## `ob` — Obfuscation / stream-safe mode
- **Arguments:** `[on | off | auto | status]`
- **Routes to:** CLI tool `$PLUGIN_ROOT/LIFEOS/TOOLS/Obfuscate.ts`
- **Behavior:** Toggle or inspect stream-safe obfuscation mode (nicknames instead of emails in statusline; Pulse Observer mode; auto-activates when OBS runs):
  - `ob` -> `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/Obfuscate.ts" toggle`
  - `ob on` / `ob off` / `ob auto` / `ob status` -> pass subcommand directly and report the single-line result.

## `p` — Parallelize work
- **Arguments:** `[optional: which work to parallelize]`
- **Routes to:** Session control / multi-agent dispatch (AGY subagents or `run_workflow`)
- **Behavior:** Split independent parts of the work in flight (read from live state: ISA criteria, `git status`, task files) and run them concurrently across disjoint file ownership:
  - **Level 1 (`p`, `p1`):** Split clearly independent pieces; keep critical path inline.
  - **Level 2 (`pp`, `p2`, `ff`):** Split harder; run research, tests, and checks alongside the build; use a workflow when there are several separable parts.
  - **Level 3 (`ppp`, `p3`, `fff`):** Maximum independent granularity fanned out via workflow/subagents with parallel verification lanes.
  - Lead with one line naming the level and split. Track every part to completion, verify joined results, and never bypass permission gates.

## `p1` — Parallelize (level 1)
- **Arguments:** `[optional: which work to parallelize]`
- **Routes to:** Same behavior as `p` at **Level 1**.

## `p2` — Parallelize (level 2)
- **Arguments:** `[optional: which work to parallelize]`
- **Routes to:** Same behavior as `p` (`pp` / `ff`) at **Level 2**.

## `p3` — Parallelize (level 3)
- **Arguments:** `[optional: which work to parallelize]`
- **Routes to:** Same behavior as `p` (`ppp` / `fff`) at **Level 3**.

## `pv` — Post video
- **Arguments:** `[optional: post slug or URL] [optional: length, default 2m]`
- **Routes to:** Skill `video-essay` (`skills/video-essay/SKILL.md`) — **Explainer** intent (with add-to-post step)
- **Behavior:** Build a short narrated explainer video for a blog post (latest published post if omitted; default length 2m), upload unlisted, and embed it into the post.

## `qf` — Quiz fundamentals
- **Arguments:** `[area] [N questions]`
- **Routes to:** Skill `explain` (`skills/explain/SKILL.md`, `skills/explain/Intents/QuizFundamentals.md`) — **QuizFundamentals** intent
- **Behavior:** Run a graded quiz on the fundamentals of a project, work area, or infrastructure component, weighted to past misses and recent changes, recording every answer. Empty argument defaults to the current conversation's area (or offers the most overdue areas).

## `r` — Recommend
- **Arguments:** `[optional: which question or choice]`
- **Routes to:** Session control (read-only)
- **Behavior:** Answer "what do you recommend?" for every open question or choice in the prior message (or only the named one): one clear pick and a concise grounded reason per item, naming a runner-up only when close and stating what would flip the call. Read-only; never starts work (a following `y` approves all picks).

## `ri` — Read it aloud
- **Arguments:** `[url | file | text | stop | pause | resume | status]`
- **Routes to:** Skill `read-it` (`skills/read-it/SKILL.md`)
- **Behavior:** Read content aloud in the assistant's configured TTS voice. Bare `ri` reads the most recent substantive output or source in context; `stop` / `pause` / `resume` / `status` route to playback controls.

## `rs` — Restore sessions
- **Arguments:** `[id | name | --all | list]`
- **Routes to:** CLI tool `$PLUGIN_ROOT/LIFEOS/TOOLS/Sessions.ts`
- **Behavior:** Restore registered sessions from `MEMORY/STATE/live-sessions/` whose terminal exited:
  - `rs` or `rs --all` -> `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/Sessions.ts" restore --all`
  - `rs <id or name>` -> `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/Sessions.ts" restore <query>`
  - `rs list` -> `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/Sessions.ts" list`
  - Outside kitty, relay printed resume commands verbatim in a code block.

## `s` — Live status
- **Arguments:** `[optional: which run, agent, or job]`
- **Routes to:** Session control (read-only; optional Vigil check)
- **Behavior:** Inspect live state (running background tasks/subagents, task outputs, process list, ISA frontmatter) and answer: (1) what is running and finished, (2) why slow items are taking time (honestly naming the cause), and (3) honest ETA. If nothing is running, say so in one line and check `bun "$PLUGIN_ROOT/LIFEOS/VIGIL/Vigil.ts" status` when installed. Strictly read-only.

## `secupdates` — Security news digest
- **Arguments:** `[optional focus, e.g. "ransomware" or "this week"]`
- **Routes to:** Skill `security-updates` (`skills/security-updates/SKILL.md`) — **Update** intent
- **Behavior:** Produce a ranked, deduplicated security news digest from curated security sources, optionally filtered by focus or timeframe.

## `statusline` — Toggle statusline
- **Arguments:** `[on | off | status]`
- **Routes to:** CLI tool `$PLUGIN_ROOT/LIFEOS/TOOLS/StatusLine.ts`
- **Behavior:** Switch the always-visible statusline on, off, or inspect status via `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/StatusLine.ts" <on|off|status>` (default `status` when called bare). Updates the user overlay so settings merges preserve the toggle across sessions.

## `teach-me` — Interactive tutorial
- **Arguments:** `[topic]`
- **Routes to:** Skill `explain` (`skills/explain/SKILL.md`, `skills/explain/Intents/Teach.md`) — **Teach** intent
- **Behavior:** Interactive tutorial on the current conversation topic (or named topic) with ASCII diagrams, spoken/concise lesson beats, one question per beat, and quizzes.

## `tm` — Teach shortcut
- **Arguments:** `[topic]`
- **Routes to:** Skill `explain` (`skills/explain/SKILL.md`, `skills/explain/Intents/Teach.md`) — **Teach** intent
- **Behavior:** Short alias for `teach-me`.

## `voice` — Toggle voice mode
- **Arguments:** `[on | off | status]`
- **Routes to:** CLI tool `$PLUGIN_ROOT/LIFEOS/TOOLS/VoiceMode.ts`
- **Behavior:** Toggle or inspect session-scoped voice mode via `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/VoiceMode.ts" $ARGUMENTS` (bare toggles). Report the single-line confirmation and relay any warnings; when enabled, end replies with a short `SPOKEN:` summary.

## `ws` — Word summary (N levels)
- **Arguments:** `[N] <topic | url | youtube | file | text | question | "this">`
- **Routes to:** Skill `fabric` (`skills/fabric/SKILL.md`, `skills/fabric/Intents/WordSummary.md`) — **WordSummary** intent
- **Behavior:** Tell anything at N levels from N words down to 1 word (default N = 5; e.g., `ws 3 <text>` or `ws 8 this`). Validated with `skills/fabric/Tools/WordSummaryCheck.ts`. Empty argument or `"this"` / `"that"` summarizes the current conversation's subject.

## `y` — Approve proposed action ("yes, do it")
- **Arguments:** `[optional: which proposed action]`
- **Routes to:** Session control (inline)
- **Behavior:** Explicit approval of the action(s) just proposed; proceed without re-asking. When multiple questions/actions were presented, bare `y` approves all as recommended (arguments narrow to one). If nothing was proposed and work is in flight, behaves identically to `c` (continue). Never bypasses public-repo, release, or high-risk gates, and never implicitly launches a multi-agent Workflow.
