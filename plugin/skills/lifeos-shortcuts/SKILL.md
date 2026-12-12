---
name: lifeos-shortcuts
description: "LifeOS command shortcuts adapted for Antigravity (AGY) from Daniel Miessler's LifeOS. Routes concise shorthands and slash-style commands (c, cs, context-search, cv, discuss, ea, ef, er, ew, f, feedback, ha, harvest, ic, isdown, lu, ob, p, p1, p2, p3, pv, qf, r, ri, rs, s, secupdates, statusline, teach-me, tm, voice, ws, y) to their kebab-case AGY skills, LifeOS tools, or session behaviors. USE WHEN the user types a bare or slash-prefixed LifeOS command shortcut or asks what a LifeOS shortcut does."
version: 1.0.0
---

# LifeOS Shortcuts

Antigravity (AGY) port of the 34 slash commands from Daniel Miessler's [LifeOS](https://github.com/danielmiessler/LifeOS) (`8.761.0`). Because Antigravity plugins expose reusable procedures as skills rather than Claude Code `.claude/commands/*.md` files, this skill maps every LifeOS command shortcut to its corresponding lowercase `kebab-case` AGY skill, `$PLUGIN_ROOT/LIFEOS/TOOLS/` CLI tool, or direct session control behavior.

For full per-command contracts, flags, exit codes, and edge cases, read [references/commands.md](references/commands.md).

## Quick Routing Table

### Skill-Routing Shortcuts

| Shortcut | Arguments | Target AGY Skill & Intent | Summary |
|---|---|---|---|
| `cs`, `context-search` | `[topic]` | `cortex` (Recall) | Search prior sessions, ISAs, and conversations by topic or date phrase |
| `cv` | `[capability]` | `hyper-frames` (CapabilityVideo) | Create a 15-30s narrated capability announcement film |
| `discuss` | `<topic \| isa> [discover\|align\|deepen] [quick\|full\|deep]` | `isa` (Discuss) | Standing alignment conversation to discover, realign, or deepen an ISA |
| `ea` | `[N] <url \| youtube \| file \| text \| "this">` | `extract-wisdom` (Alpha) | Extract N (default 24) highest-alpha, net-new ideas as ranked bullets |
| `ew` | `[instant\|fast\|basic\|full\|comprehensive] <source \| "this">` | `extract-wisdom` (Extract) | Content-adaptive wisdom extraction, contrarian takes, and quotes |
| `ef` | `[area] [short\|deep]` | `explain` (ExplainFundamentals) | Deep, current explanation of a project or infrastructure area from live sources |
| `qf` | `[area] [N questions]` | `explain` (QuizFundamentals) | Graded fundamentals quiz weighted to past misses and recent changes |
| `tm`, `teach-me` | `[topic]` | `explain` (Teach) | Interactive tutorial on the current conversation topic (or named topic) |
| `er` | `[bug:\|feature:\|praise:] <text> \| review \| triage` | `errata` | File feedback/complaints into the Errata ledger, or review/triage entries |
| `feedback` | `[bug:\|feature:\|praise:] <what happened>` | `errata` (Send) | Record feedback locally, strip private details, and draft a GitHub issue for approval |
| `ha`, `harvest` | `<url \| youtube \| file \| text>` | `harvest` (Mine) | Mine content for LifeOS adoption candidates, then ingest into Knowledge Archive |
| `lu` | `[url \| topic]` | `upgrade` | Extract system improvements from content, monitor sources, scan bookmarks |
| `pv` | `[post slug \| URL] [length, default 2m]` | `video-essay` (Explainer) | Generate narrated post explainer video and embed it in the blog post |
| `ri` | `[url \| file \| text \| stop \| pause \| resume \| status]` | `read-it` | Read content aloud (or control active playback) |
| `secupdates` | `[optional focus]` | `security-updates` (Update) | Ranked, deduplicated digest from curated security sources |
| `ws` | `[N] <topic \| url \| youtube \| file \| text \| "this">` | `fabric` (WordSummary) | N-level word summary from N words down to 1 word (default 5) |

### Session Flow & Parallelism Shortcuts

| Shortcut | Arguments | Behavior |
|---|---|---|
| `c` | `[piece of work]` | Continue working from live state until done or genuinely blocked (never bypasses gates) |
| `y` | `[proposed action]` | Approve the proposed action(s) ("yes, do it"); acts as `c` if nothing was proposed and work is in flight |
| `r` | `[question or choice]` | Read-only recommendation: give one clear pick and reason per open question |
| `s` | `[run, agent, or job]` | Read-only live status: what is running, why it is slow, and honest ETA |
| `p`, `p1` | `[work]` | Parallelize level 1: split clearly independent parts, keep critical path inline |
| `pp`, `p2`, `ff` | `[work]` | Parallelize level 2: split harder, run research/tests/checks beside build |
| `ppp`, `p3`, `fff` | `[work]` | Parallelize level 3: maximum independent parallelism (subagents or workflow) |
| `f` | `[on \| off]` | Fast-mode session toggle note (session-scoped only; never persist fast mode in config) |

### LifeOS Tool Shortcuts

| Shortcut | Arguments | Tool (`$PLUGIN_ROOT` defaults to `~/.gemini/config/plugins/lifeos`) |
|---|---|---|
| `ic` | `[--deep] [--verbose] [--json] [--quiet] [--section <name>] [--no-stamp] [--serial] [--since-tag] [--run-id <id>] [--no-ud]` | `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/IntegrityCheck.ts"` |
| `isdown` | `<domain-or-url> [--deep] [--json]` | `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/IsDown.ts"` |
| `ob` | `[on \| off \| auto \| status]` | `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/Obfuscate.ts"` |
| `rs` | `[id \| name \| --all \| list]` | `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/Sessions.ts"` |
| `statusline` | `[on \| off \| status]` | `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/StatusLine.ts"` |
| `voice` | `[on \| off \| status]` | `bun "$PLUGIN_ROOT/LIFEOS/TOOLS/VoiceMode.ts"` |

## Execution Rules

1. **Recognize both slash and bare forms**: `/cs topic` and bare `cs topic` (or bare `c`, `y`, `r`, `s`, `p`, `ri`, `ob`) trigger the matching shortcut when unambiguous.
2. **Route to the target AGY skill**: When a shortcut maps to a skill (e.g. `cs` -> `cortex`), load that skill's `SKILL.md` (and its named intent file under `Intents/`) and follow its exact procedure.
3. **Never bypass gates**: Neither `c`, `y`, nor `p`/`p1`/`p2`/`p3` bypasses safety, public-repo, release, or high-risk permission gates.
4. **Resolve paths for AGY**: Prefer `$PLUGIN_ROOT` (typically `~/.gemini/config/plugins/lifeos`) for bundled plugin scripts/skills and `~/.config/LIFEOS/USER/` (or `$LIFEOS_USER_DIR`) for user configuration and state.
