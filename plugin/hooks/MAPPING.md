# LifeOS to Antigravity (AGY) Hook Mapping

> Adapted from Daniel Miessler's [LifeOS](https://github.com/danielmiessler/LifeOS) (`8.761.0`, `.upstream/LifeOS/install/hooks/hooks.json`) for Antigravity (AGY) via `plugin/hooks/agy-bridge.ts` and `plugin/hooks.json`.

## Architecture Overview

AGY executes plugin lifecycle hooks from `plugin/hooks.json` with `CWD = <plugin-root>` and passes camelCase JSON on `stdin`. LifeOS hooks expect Claude Code's snake_case JSON on `stdin` and emit either plain-text reminders (`<system-reminder>`, `<time-now>`, `<lifeos-memory>`) or Claude Code hook JSON (`hookSpecificOutput`, `decision`, `reason`).

`plugin/hooks/agy-bridge.ts` bridges the two contracts:

1. **Environment normalization**: Sets `PLUGIN_ROOT`, `AGY_PLUGIN_ROOT`, `CLAUDE_PLUGIN_ROOT`, `LIFEOS_DIR` (`<pluginRoot>/LIFEOS`), `LIFEOS_CONFIG_DIR` (`$LIFEOS_CONFIG_DIR` or `~/.config/LIFEOS`), and `LIFEOS_HARNESS=agy`. `plugin/LIFEOS/TOOLS/Paths.ts` checks `AGY_PLUGIN_ROOT || PLUGIN_ROOT || CLAUDE_PLUGIN_ROOT` so all downstream LifeOS hooks and tools resolve paths cleanly.
2. **Per-turn deduplication (`PreInvocation` -> `UserPromptSubmit`)**: AGY fires `PreInvocation` before every model call in a tool loop, while LifeOS `UserPromptSubmit` hooks expect to run once per user prompt. The bridge hashes `(conversationId, lastUserInput)` into a marker file in `os.tmpdir()` (`lifeos-agy-turn-<hash>.json`, overridable via `LIFEOS_AGY_TURN_DIR`) and returns `{}` immediately on repeat model calls within the same user turn.
3. **Stop loop-breaker**: If `stdin.continuationActive === true`, `agy-bridge.ts` immediately outputs `{}` and exits `0` without running Stop hooks, preventing infinite continuation loops.
4. **Non-blocking async execution**: Upstream `"async": true` hooks are spawned detached (`proc.unref()`) so AGY's synchronous hook loop never stalls. Setting `LIFEOS_AGY_DISABLE_ASYNC=1` disables background spawns for fast, deterministic tests.
5. **Fail-open safety**: Non-security hook errors or timeouts log concisely to `stderr` and fail open (`{"decision":"allow"}` for `PreToolUse`, `{}` for all other events). Security hooks (`TextingGuard.hook.ts`, when armed via `LIFEOS_TEXTING_SESSION` / `LIFEOS_TEXTING_STATE`) fail closed on exit code `2` or timeout.

---

## Event Mapping

| Upstream LifeOS (Claude Code) Event | AGY Plugin Event | Bridge Behavior |
|---|---|---|
| `SessionStart` | `SessionStart` | Runs `LoadContext` sync + `FreshnessCache` detached; aggregates stdout into `injectSteps`. |
| `UserPromptSubmit` | `PreInvocation` | Deduplicated per `(conversationId, lastUserInput)`; runs prompt-context hooks in parallel + async hooks detached; aggregates stdout into `injectSteps`. |
| `PreToolUse` | `PreToolUse` | Translates AGY tool call to Claude Code format; runs matching hooks; maps exit `2` / `decision: "block"` / `permissionDecision: "deny"` to `{"decision":"deny","reason":...}`, else `{"decision":"allow"}`. |
| `PostToolUse` | `PostToolUse` | Translates AGY tool call; runs `PostToolObserver` + tool-specific hooks + detached `EventLogger`; always returns `{}`. |
| `PostToolUseFailure` | `PostToolUse` (when `error` present) | Emulated when AGY `PostToolUse` includes `error`; forwards `hook_event_name: "PostToolUseFailure"` to `AlgorithmNudge` (sync) and `EventLogger` (detached). |
| `Stop` | `Stop` | Immediately returns `{}` when `continuationActive === true`; otherwise runs sync Stop chain + detached async hooks; maps `decision: "block"` to `{"decision":"continue","reason":...}`, else `{}`. |
| `StopFailure` | `Stop` (when `error` present) | Emulated when AGY `Stop` includes `error`; forwards `hook_event_name: "StopFailure"` to `EventLogger` and `TabState` (detached). |
| `SessionEnd` | *(none in AGY)* | No native AGY `SessionEnd` hook event; hooks skipped automatically (available for manual/scheduled CLI runs). |
| `ConfigChange` | *(none in AGY)* | No native AGY `ConfigChange` hook event; skipped. |
| `PermissionRequest` | *(none in AGY)* | No native AGY `PermissionRequest` hook event; skipped. |
| `Notification` | *(none in AGY)* | No native AGY `Notification` hook event; skipped. |

---

## Tool Name & Input Translation (`PreToolUse` / `PostToolUse`)

| AGY Tool (`toolCall.name`) | Claude Code Tool (`tool_name`) | Argument Translation (`toolCall.args` -> `tool_input`) |
|---|---|---|
| `run_command` | `Bash` | `CommandLine` -> `command` |
| `read_file` | `Read` | `Path` -> `file_path`, `StartLine` -> `offset`, `EndLine` -> `limit` |
| `edit_file` | `Edit` | `Path` -> `file_path`, `Target` -> `old_string`, `Replacement` -> `new_string`, `Edits` -> `edits` |
| `write_file` | `Write` | `Path` -> `file_path`, `Content` -> `content` |
| `invoke_subagent` | `Agent` | `TypeName` -> `subagent_type`, `Role` -> `description`, `Prompt` -> `prompt`, `Model` -> `model` |
| `ask_question` | `AskUserQuestion` | `questions` -> `questions` |
| *(other)* | *(passthrough)* | Original `name` and `args` passed through unchanged |

---

## Complete Upstream Hook Inventory

Every hook declared in `.upstream/LifeOS/install/hooks/hooks.json` (plus notable unregistered/embedded LifeOS hooks) is accounted for below.

### `SessionStart` -> AGY `SessionStart`

| Upstream Hook | Mode in AGY | Rationale |
|---|---|---|
| `HookHealer.hook.ts` | **Skipped** | Rewrites `~/.claude/settings.json` to repair Claude Code hook entries; inapplicable and mutates non-AGY config. |
| `KittyEnvPersist.hook.ts` | **Skipped** | Persists Kitty terminal `KITTY_LISTEN_ON` / `KITTY_WINDOW_ID` and resets Kitty tab titles; inapplicable to AGY. |
| `LoadContext.hook.ts` | **Sync** (8s) | Loads LifeOS dynamic context (wisdom frames, advisory findings, work board digest, active work summary) into `injectSteps`. |
| `LIFEOS/TOOLS/FreshnessCache.ts --quiet` | **Detached Async** | Refreshes freshness cache in background without delaying session startup. |
| `LIFEOS/TOOLS/SettingsBackport.ts` & `MergeSettings.ts` | **Skipped** | Merges `settings.system.json` + `settings.user.json` into `~/.claude/settings.json`; Claude Code-specific settings mutation. |

### `UserPromptSubmit` -> AGY `PreInvocation` (deduplicated per turn)

| Upstream Hook | Mode in AGY | Rationale |
|---|---|---|
| `SessionTitle.hook.ts` | **Skipped** | Emits Claude Code-only `hookSpecificOutput.sessionTitle` which has no AGY hook stdout equivalent. |
| `PromptProcessing.hook.ts` | **Detached Async** | Upstream `"async": true` (30s); processes prompt classification and observability in background. |
| `SatisfactionCapture.hook.ts` | **Detached Async** | Upstream `"async": true` (20s); captures sentiment/rating signals asynchronously. |
| `VersionDrift.hook.ts` | **Sync** (4s, parallel) | Deterministic git tag drift reminder; returns `additionalContext` when drifted. |
| `DriftReminder.hook.ts` | **Sync** (4s, parallel) | Emits per-turn format contract reminder via `additionalContext`. |
| `MemoryTurnStart.hook.ts` | **Sync** (6s, parallel) | Injects hot-layer memory, delta surface, and query-scoped BM25 retrieval (`<lifeos-memory>`, `<lifeos-ground>`). |
| `AlgorithmNudge.hook.ts` | **Sync** (4s, parallel) | Emits Algorithm live nudges via `additionalContext`. |
| `TimeContext.hook.ts` | **Sync** (4s, parallel) | Injects live wall-clock `<time-now>` and prompt shape line. |
| `VoiceMode.hook.ts` | **Sync** (3s, parallel) | Fast no-op when voice mode is off; injects voice instructions if enabled. |
| `ModelDriftGuard.hook.ts` | **Sync** (4s, parallel) | Compares `modelName` against configured model rung; emits warning if drifted. |
| `TurnRecord.hook.ts` | **Detached Async** | Upstream `"async": true` (15s); records turn metadata asynchronously. |

### `PreToolUse` -> AGY `PreToolUse`

| Upstream Hook | Mode in AGY | Rationale |
|---|---|---|
| `AgentInvocation.hook.ts` (`Agent`) | **Sync** (4s) | Runs on `invoke_subagent` (`Agent`); records subagent dispatch telemetry in `subagent-events.jsonl`. |
| `TabState.hook.ts` (`AskUserQuestion`) | **Conditional Detached Async** | Runs detached on `ask_question` (`AskUserQuestion`) only when `KITTY_LISTEN_ON` is set; pure Kitty terminal UI plumbing otherwise skipped. |
| `TextingGuard.hook.ts` *(security boundary)* | **Conditional Sync** (10s, security) | Runs on any matched tool whenever `LIFEOS_TEXTING_SESSION` or `LIFEOS_TEXTING_STATE` is set; preserves fail-closed exit code `2` -> `{"decision":"deny","reason":...}`. |
| `SubagentGitSandbox.hook.ts` *(unregistered upstream)* | **Skipped** | Unregistered in upstream `hooks.json`; relies on macOS `sandbox-exec` + Claude Code `updatedInput` command rewriting, which AGY `PreToolUse` stdout does not support. |

### `PostToolUse` & `PostToolUseFailure` -> AGY `PostToolUse`

| Upstream Hook | Mode in AGY | Rationale |
|---|---|---|
| `AgentInvocation.hook.ts` (`Agent`) | **Sync** (4s) | Runs on `invoke_subagent` (`Agent`) completion to record duration and stop event. |
| `TabState.hook.ts` (`AskUserQuestion`) | **Conditional Detached Async** | Runs detached on `ask_question` completion only when `KITTY_LISTEN_ON` is set. |
| `PostToolObserver.hook.ts` (`*`) | **Sync** (15s) | Consolidated catchall observer; internally runs `AlgorithmNudge`, `SystemChangeSurface`, `ISASync`, `CheckpointPerISC`, `AtlasEventCapture`, and `KnowledgeWriteGuard`. |
| `EventLogger.hook.ts` (`*`) | **Detached Async** | Upstream `"async": true`; appends tool activity and skill execution telemetry asynchronously. |
| `EventLogger.hook.ts` (`PostToolUseFailure`) | **Detached Async** (on `error`) | Triggered when AGY `PostToolUse` payload carries `error`; logs to `tool-failures.jsonl`. |
| `AlgorithmNudge.hook.ts` (`PostToolUseFailure`) | **Sync** (4s, on `error`) | Triggered when AGY `PostToolUse` payload carries `error`; tracks tool failure streaks. |

### `Stop` & `StopFailure` -> AGY `Stop`

| Upstream Hook | Mode in AGY | Rationale |
|---|---|---|
| `LastResponseCache.hook.ts` | **Sync** (4s) | Caches last assistant response for downstream rating/drift hooks. |
| `ISARenderOnStop.hook.ts` | **Sync** (3s) | Fast debounce queue check; spawns `ISARender.ts` detached only for completed/edited ISAs. |
| `StopGates.hook.ts` | **Sync** (10s) | Runs consolidated stop gates (`IsaCodeSyncGate`, `VerificationGate`, `FormatGate`, advisory ISA/deploy gates). Translates `{"decision":"block"}` to AGY `{"decision":"continue","reason":...}`. |
| `MemoryReviewFire.hook.ts` | **Sync** (4s) | Tracks turn thresholds and spawns background memory reviewer when due. |
| `TurnOutcome.hook.ts` | **Sync** (4s) | Records K1 turn outcome; runs last in the sync chain to observe final turn state. |
| `TabState.hook.ts` (`Stop` / `StopFailure`) | **Detached Async** | Terminal tab update + doctrine mark turn-close bookkeeping; runs detached so Stop never stalls on Kitty or transcript flush wait. |
| `VoiceCompletion.hook.ts` | **Detached Async** | Upstream `"async": true`; voice synthesis notification in background. |
| `MemoryHealthGate.hook.ts` | **Detached Async** | Upstream `"async": true` (15s); background memory health check. |
| `VigilTaskSummary.hook.ts` | **Detached Async** | Upstream `"async": true` (15s); background task summary telemetry. |
| `MemoryIndexRefresh.hook.ts` | **Detached Async** | Upstream `"async": true` (60s); refreshes BM25 memory index in background. |
| `MicroIntegrity.hook.ts` | **Detached Async** | Upstream `"async": true` (180s); periodic lightweight integrity audit. |
| `BlockerText.hook.ts` | **Detached Async** | Upstream `"async": true`; remote blocker notification. |
| `EventLogger.hook.ts` (`StopFailure`) | **Detached Async** (on `error`) | Triggered when AGY `Stop` payload carries `error`; logs stop failure event. |

### Unmapped Upstream Events (No AGY Plugin Hook Equivalent)

| Upstream Event | Upstream Hooks | Mode in AGY | Rationale |
|---|---|---|---|
| `SessionEnd` | `WorkCompletionLearning.hook.ts`, `SessionCleanup.hook.ts`, `UpdateCounts.hook.ts`, `DocIntegrity.hook.ts`, `IntegrityCheck.hook.ts` | **Skipped** | AGY has no `SessionEnd` plugin hook lifecycle event. Users can invoke these scripts manually or via scheduled maintenance jobs. |
| `ConfigChange` | `EventLogger.hook.ts` | **Skipped** | AGY has no `ConfigChange` hook event. |
| `PermissionRequest` | `TabState.hook.ts` | **Skipped** | AGY has no `PermissionRequest` hook event (and `TabState` is Kitty-only UI plumbing). |
| `Notification` | `BlockerText.hook.ts` | **Skipped** | AGY has no `Notification` hook event (`BlockerText` still fires detached on `Stop`). |
