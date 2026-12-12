# LifeOS 8.761.0 — the Life Operating System (Antigravity rules)

> **Credit:** LifeOS is created and maintained by **Daniel Miessler** — <https://github.com/danielmiessler/LifeOS> (MIT License). This file is the `lifeos-agy` adaptation of upstream `install/CLAUDE.template.md` (LifeOS `8.761.0`) for the Antigravity (AGY) plugin format. All philosophy, TELOS, the Algorithm, documentation, skills, agents, and hooks are Daniel Miessler's work; only packaging and paths were adapted.

> **LifeOS is the AI harness that moves you from current state to ideal state — an intent engineering platform. The DA is the principal's AI assistant. Pulse is the Life Dashboard.**
> Canonical thesis: `$PLUGIN_ROOT/LIFEOS/DOCUMENTATION/LifeOs/LifeOsThesis.md`. Everyone running LifeOS names their own DA.

## Path conventions (AGY)

| Upstream (Claude Code)          | AGY plugin                                                         |
| ------------------------------- | ------------------------------------------------------------------ |
| `~/.claude/LIFEOS/...` (SYSTEM) | `$PLUGIN_ROOT/LIFEOS/...` (read-only, shipped by the plugin)       |
| `~/.claude/LIFEOS/USER/...`     | `~/.config/LIFEOS/USER/...` (private principal data, never shipped) |
| `~/.claude/skills/PascalCase/`  | `$PLUGIN_ROOT/skills/kebab-case/` (e.g. `HillClimb` → `hill-climb`) |
| `~/.claude/agents/Name.md`      | `$PLUGIN_ROOT/agents/kebab-name.md` (e.g. `ClaudeResearcher` → `claude-researcher`) |
| `settings.json` hooks           | `$PLUGIN_ROOT/hooks.json` → `hooks/agy-bridge.ts` → LifeOS hooks   |
| `Skill("Name")`                 | invoke the kebab-case plugin skill                                 |
| `Agent(subagent_type="Name")`   | `invoke_subagent` with the kebab-case agent name                   |

`$PLUGIN_ROOT` is the installed plugin directory (`AGY_PLUGIN_ROOT` / `PLUGIN_ROOT` in hook and tool environments). The USER root can be overridden with `LIFEOS_CONFIG_DIR` (default `~/.config/LIFEOS`). Never write principal data into `$PLUGIN_ROOT`; never copy USER data into the plugin.

## Constitutional layer

Constitutional rules, the unified response format, verification doctrine, hard prohibitions, security protocol, and operational rules all live in the system prompt: **`$PLUGIN_ROOT/LIFEOS/LIFEOS_SYSTEM_PROMPT.md`**. It is injected at `SessionStart` by the hook bridge when available; if it is not already in context, read it before doing substantive work. When this file and the system prompt disagree, the system prompt wins.

Architecture overview (read at session start): **`$PLUGIN_ROOT/LIFEOS/DOCUMENTATION/ARCHITECTURE_SUMMARY.md`**.

This file is the **routing table** — it tells you where everything lives. Everything below is **on-demand** lookup: read a doc only when the task needs it.

## Principal identity (activate after scaffolding USER data)

The five identity files are commented out until the principal runs `./scripts/scaffold-user.sh` (or the LifeOS setup skill) and fills them in. Once populated, remove the comment markers so they load as standing context:

<!--
@~/.config/LIFEOS/USER/TELOS/PRINCIPAL_TELOS.md
@~/.config/LIFEOS/USER/PRINCIPAL/PRINCIPAL_IDENTITY.md
@~/.config/LIFEOS/USER/DIGITAL_ASSISTANT/DA_IDENTITY.md
@~/.config/LIFEOS/USER/PROJECTS.md
@~/.config/LIFEOS/USER/CONFIG/OPERATIONAL_PREFERENCES.md
-->

If these files are absent, do not invent principal details — say the USER scaffold is not set up and offer to run setup.

## LifeOS system docs (paths under `$PLUGIN_ROOT/LIFEOS/DOCUMENTATION/` unless noted)

**Foundations**
- Life OS thesis — `LifeOs/LifeOsThesis.md` (canonical source of truth)
- Life OS schema — `LifeOs/LifeOsSchema.md` (biography-flat, frontmatter contract)
- Hill climbing (the one loop LifeOS runs; `hill-climb` skill is its front door) — `LifeOs/HillClimbing.md`
- System prompt — `$PLUGIN_ROOT/LIFEOS/LIFEOS_SYSTEM_PROMPT.md`
- System architecture (master doc) — `LifeosSystemArchitecture.md`
- Architecture summary — `ARCHITECTURE_SUMMARY.md`
- Core components (two-tier component map) — `CoreComponents.md`
- System/user boundary (which files are SYSTEM vs USER) — `SystemUserBoundary.md`

**Thinking, memory, extension**
- Algorithm (the unified thinking system) — `Algorithm/AlgorithmSystem.md`; current spec `$PLUGIN_ROOT/LIFEOS/ALGORITHM/` (see `LATEST`)
- ISA (ideal-state artifact) — `ISA/ISASystem.md`; format spec `ISA/ISAFormat.md`
- Cortex (memory) — `Memory/MemorySystem.md`
- Skills — `Skills/SkillSystem.md` (AGY: `$PLUGIN_ROOT/skills/<kebab-name>/SKILL.md`)
- Hooks — `Hooks/HookSystem.md` (AGY: `$PLUGIN_ROOT/hooks.json` bridges `SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `Stop`)
- Agents — `Agents/AgentSystem.md` (AGY: `$PLUGIN_ROOT/agents/*.md`)
- Delegation — `Delegation/DelegationSystem.md` (retired except § Dispatch practice: how a leg is sent)
- Router (who runs what, on which model, at what effort; `bun $PLUGIN_ROOT/LIFEOS/ROUTER/Router.ts lanes|resolve|status`) — `Router/RouterSystem.md`
- Workflows (typed actions + `*.workflow.yaml`; `bun $PLUGIN_ROOT/LIFEOS/WORKFLOWS/workflow.ts help --json`) — `Workflows/WorkflowsSystem.md`
- Assay (output checks against the ideal state: deterministic asserts, calibrated judges, receipts; `assay` skill) — `Assay/AssaySystem.md`
- Testing doctrine — `Testing/TestingDoctrine.md`

**Security**
- Security (defensive architecture) — `Security/README.md`; conceptual model `Security/SecurityModel.md`
- Security Rings (trust rings; `bun $PLUGIN_ROOT/LIFEOS/RINGS/Rings.ts validate|list|resolve`) — `SecurityRings/SecurityRingsSystem.md`
- Containment policy — `Tools/Containment.md`
- Achilles (vulnerability management; `bun $PLUGIN_ROOT/LIFEOS/TOOLS/Achilles.ts`) — `Achilles/AchillesSystem.md`

**State, ledgers, and records**
- Pulse (Life Dashboard) — `Pulse/PulseSystem.md`; metadata catalog `Pulse/PulseMetadata.md`; tooltips `Pulse/Tooltips.md`; DA subsystem `Pulse/DaSubsystem.md`; terminal tabs `Pulse/TerminalTabs.md`
- Ledger (versioning, update registry, integrity gate) — `Ledger/LedgerSystem.md`
- Upgrades (system-improvement queue) — `Upgrades/UpgradesSystem.md`
- Errata (complaint ledger → Upgrades; `errata` skill) — `Errata/ErrataSystem.md`
- Atlas (current state of everything you own) — `Atlas/AtlasSystem.md`
- STATVS (the permanent record; `bun $PLUGIN_ROOT/LIFEOS/STATVS/Statvs.ts verify|drill|compare <view>`) — `Statvs/StatvsSystem.md`
- CENSVS (register of everything LifeOS owns or watches; `bun $PLUGIN_ROOT/LIFEOS/CENSVS/Censvs.ts kinds|list|show <id>`) — `Censvs/CensvsSystem.md`
- Vera (versioned ideal-state profiles of people) — `Vera/VeraSystem.md`
- People (one record per person; `bun $PLUGIN_ROOT/LIFEOS/PEOPLE/People.ts who <q>`) — `People/PeopleSystem.md`
- Socrates (standing-question ledger; `bun $PLUGIN_ROOT/LIFEOS/SOCRATES/Socrates.ts`) — `Socrates/SocratesSystem.md`
- Risk register (TELOS `## Risks`; `bun $PLUGIN_ROOT/LIFEOS/TOOLS/TelosRisks.ts list|show|validate --links`) — `Telos/RiskRegister.md`
- Freshness convention (`lifeos-freshness-v1`) — `Freshness/FreshnessSystem.md`

**Capture, routing, and services**
- Synapse (input router: capture → ledger → grade vs TELOS → route) — `Synapse/SynapseSystem.md`
- Conduit (sensory layer: local current-state capture) — `Conduit/ConduitSystem.md`
- Work system (capture surfaces → private GitHub Issues) — `Work/WorkSystem.md`
- Vigil (always-on monitoring layer; per-install state in `~/.config/LIFEOS/USER/VIGIL/`) — `Vigil/VigilSystem.md`
- Location (`bun $PLUGIN_ROOT/LIFEOS/LOCATION/Location.ts now`) — `Location/LocationSystem.md`
- Background services — `Services/BackgroundServices.md`
- Notifications — `Notifications/NotificationSystem.md`
- Observability — `Observability/ObservabilitySystem.md`
- Feed — `Feed/FeedSystem.md` · Fabric — `Fabric/FabricSystem.md`

**Front doors and optional surfaces** (upstream-specific; may not apply under AGY)
- Hermes sidecar — `Hermes/HermesSidecar.md` · Lockbox (MCP door, designed) — `Lockbox/LockboxSystem.md`
- Maestro front door — `Maestro/MaestroFrontDoor.md` · Codex front door — `Codex/CodexFrontDoor.md`
- Tex (iMessage via Relay) — `Tex/TexSystem.md` · Dictation — `Dictation/DictationSystem.md` · Voice mode — `VoiceMode/VoiceMode.md`
- Session restore — `Sessions/SessionRestore.md` · Helm terminal — `Terminal/Helm.md` · Overage lane — `Overage/OverageSystem.md`
- Bunker (application harness concept) — `Bunker/BunkerSystem.md` · AS3 probes — `$PLUGIN_ROOT/LIFEOS/AS3/Probes.ts`

**Reference**
- Configuration — `Config/ConfigSystem.md`
- CLI tools — `Tools/Cli.md`; CLI-first architecture `Tools/CliFirstArchitecture.md`; tools reference `Tools/Tools.md`
- AI writing patterns — `Writing/AIWritingPatterns.md`
- Spinner verbs + tips — `Spinner/SpinnerSystem.md` · Brand assets — `BrandAssets.md`
- Setup — `Setup/`

## Agents (AGY subagents in `$PLUGIN_ROOT/agents/`)

| Agent | Role |
| --- | --- |
| `opus` | Main workhorse: judgment-heavy build or read-only audit (never audits its own build) |
| `sonnet` | Executor once the approach is settled |
| `haiku` | Cheap near-mechanical worker (renames, boilerplate, one-file fixes) |
| `fable` | Read-only in-family deep second look on high-stakes work |
| `sol` | OpenAI lane via `codex exec`: build or exhaustive audit |
| `astra` | OpenAI flagship sweep; only when the principal names it |
| `argon` | Google cross-vendor opinion with Search grounding |
| `grok` | xAI side lane; never an auditor |
| `claude-researcher`, `gemini-researcher`, `perplexity-researcher`, `codex-researcher` | Research-skill sweeps only |
| `socrates` | Socratic tutor; never gives the answer |

Routing rules live in `Router/RouterSystem.md`. Persona and tool restrictions are documented in each agent file's *AGY Adaptation Notes*.

## Principal — identity and voice (paths under `~/.config/LIFEOS/USER/`)

Populated by `./scripts/scaffold-user.sh` + setup. Typical layout:
- Principal identity — `PRINCIPAL/PRINCIPAL_IDENTITY.md`
- Career & resume — `PRINCIPAL/RESUME.md`
- Writing style — `PRINCIPAL/WRITINGSTYLE.md`
- Pronunciations — `PRINCIPAL/PRONUNCIATIONS.json`
- DA identity — `DIGITAL_ASSISTANT/DA_IDENTITY.md`
- Contacts — `CONTACTS.md` · Definitions — `DEFINITIONS.md` · Core content themes — `CANONICAL_CONTENT.md`

## Principal — life goals

- TELOS (single source of truth, unified H2 sections) — `~/.config/LIFEOS/USER/TELOS/TELOS.md`
- Auto-generated derivative — `~/.config/LIFEOS/USER/TELOS/PRINCIPAL_TELOS.md`
- Dimension percentages — `~/.config/LIFEOS/USER/TELOS/LIFEOS_STATE.json`
- Freshness convention — `$PLUGIN_ROOT/LIFEOS/DOCUMENTATION/Freshness/FreshnessSystem.md`

## Principal — work (paths under `~/.config/LIFEOS/USER/`)

Conventional locations; create each folder when you first put something in it.
- Business — `BUSINESS/` · Health — `HEALTH/` · Finances — `FINANCES/`
- Integration configs — `INTEGRATIONS/*.yaml` · Work system — `WORK/config.yaml`
- Projects — `PROJECTS.md` · Operational preferences — `CONFIG/OPERATIONAL_PREFERENCES.md`
- Secrets — a LifeOS `.env` (see `OPERATIONAL_PREFERENCES.md`). Never read secret values into context, echo them, or send them to any service.

## Project-specific rules

A project's own `AGENTS.md` / workspace rules load only when AGY opens that workspace; they take precedence for project conventions, while LifeOS constitutional rules still apply.
