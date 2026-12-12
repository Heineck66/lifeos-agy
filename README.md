# lifeos-agy

<img src="plugin/assets/logo.svg" alt="LifeOS" width="96" height="96" align="right">

An [Antigravity (AGY)](https://antigravity.google) plugin adaptation of **LifeOS** by **Daniel Miessler**.

> ## Credits
>
> **LifeOS** — the Life Operating System — is created and maintained by **Daniel Miessler**.
>
> - Upstream: **<https://github.com/danielmiessler/LifeOS>** (MIT License)
> - Website: <https://ourlifeos.ai>
> - Adapted version: **`8.761.0`** (upstream commit `94bd8f25a2d4375f7e98be17b3a87acee3691be5`)
>
> All core LifeOS philosophy, TELOS, the Algorithm, documentation, skills, agent personas, and hook logic are Daniel Miessler's work. This repository only repackages them for AGY. See [`CREDITS.md`](CREDITS.md) and [`LICENSE`](LICENSE).

## What LifeOS is

LifeOS is an intent engineering platform: an AI harness that captures what you are ultimately trying to achieve (your **TELOS**), conveys that intent to your AI on every task, and verifies the output against it — one loop, current state → ideal state, via the **Algorithm** and verifiable ideal-state criteria.

## What was adapted for AGY

| Upstream (Claude Code) | lifeos-agy |
| --- | --- |
| `~/.claude/` install via `install.sh` | Self-contained AGY plugin in `plugin/` |
| `CLAUDE.md` from `CLAUDE.template.md` | `plugin/rules/AGENTS.md` — same routing table, `$PLUGIN_ROOT` paths, under AGY's 24 KB rule cap |
| `settings.json` hooks | `plugin/hooks.json` + `plugin/hooks/agy-bridge.ts` bridging `SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `Stop` |
| `agents/PascalCase.md` with Claude-only frontmatter (`persona`, `voice`, `permissions`, `maxTurns`, …) | `plugin/agents/kebab-case.md` with AGY subagent frontmatter (`name`, `description`, `tools`, `mainAgent`, `subagent`, `model`, `commandExecutionPolicy`); personas and tool prohibitions preserved in each body's *AGY Adaptation Notes* |
| Claude tool names (`Read`, `Bash`, `WebSearch`, …) | AGY tool names (`read_file`, `run_command`, `search_web`, …) |
| Model aliases `haiku` / `sonnet` / `opus` / `fable` | AGY `flash` / `pro` / `inherit` |
| `skills/PascalCase/` | `plugin/skills/kebab-case/` |
| `~/.claude/LIFEOS/USER/` | `~/.config/LIFEOS/USER/` (overridable with `LIFEOS_CONFIG_DIR`), never inside the plugin |
| `LIFEOS/TOOLS/Paths.ts` | Also honours `AGY_PLUGIN_ROOT` / `PLUGIN_ROOT` |

## Repository layout

```
lifeos-agy/
├── plugin/                     # the AGY plugin (install this directory)
│   ├── plugin.json             # manifest (AGY v1 schema)
│   ├── assets/logo.svg
│   ├── rules/AGENTS.md         # routing table / standing rules
│   ├── agents/*.md             # 13 subagents
│   ├── skills/<name>/SKILL.md  # LifeOS skills
│   ├── hooks.json, hooks/      # lifecycle hook bridge + LifeOS hooks
│   ├── LIFEOS/                 # system prompt, Algorithm, docs, tools, USER_TEMPLATE
│   ├── package.json            # shared runtime deps (yaml)
│   └── LICENSE                 # upstream MIT license
├── scripts/
│   ├── scaffold-user.sh        # non-destructive USER scaffold
│   ├── podman-agent.sh         # isolated Podman runner (delegates streaming to herdr-agent-monitor)
│   └── sync-upstream.sh        # refresh .upstream/ from danielmiessler/LifeOS
├── containers/Containerfile.agent
├── tests/
│   ├── agy-bridge.test.ts
│   └── plugin-structure.test.ts
├── CREDITS.md
└── LICENSE
```

## Validate and install

```bash
cd plugin && bun install && cd ..        # runtime deps for hooks/tools
bun test tests/                          # structural checks
agy plugin validate --strict ./plugin    # AGY schema validation
agy plugin install ./plugin
```

## Scaffold your USER data

```bash
./scripts/scaffold-user.sh --dry-run     # preview
./scripts/scaffold-user.sh               # copy missing template files
```

Copies `plugin/LIFEOS/USER_TEMPLATE/**` into `${LIFEOS_CONFIG_DIR:-$HOME/.config/LIFEOS}/USER/`, **only creating files that do not already exist** — your own files are never overwritten. Secrets live alongside it in `${LIFEOS_CONFIG_DIR:-$HOME/.config/LIFEOS}/.env`, and `USER/CONFIG/inference-vendor.json` only governs standalone background script inference (`Inference.ts`, while interactive sessions run natively on AGY). Then fill in:

- `TELOS/PRINCIPAL_TELOS.md`
- `PRINCIPAL/PRINCIPAL_IDENTITY.md`
- `DIGITAL_ASSISTANT/DA_IDENTITY.md`
- `PROJECTS.md`
- `CONFIG/OPERATIONAL_PREFERENCES.md`

and uncomment the identity block in `plugin/rules/AGENTS.md` (or your installed copy).

## Development workflow (Podman + Herdr)

Porting work is done by several AI agents in parallel, each confined to its own container and its own file-ownership scope (e.g. one agent porting skills, another porting agents/rules, another the hook bridge).

- **Isolation:** `./scripts/podman-agent.sh` runs `agy` (default) or `claude` inside a rootless Podman container built from `containers/Containerfile.agent`. The only host path mounted read-write is this repository at `/workspace`; capabilities are dropped, `no-new-privileges` is set, and `/tmp` is a tmpfs.
- **Auth:** subscription credentials live in dedicated named volumes (`lifeos-agy-auth`, `lifeos-claude-auth`), mounted read-only and copied into the ephemeral container home, so host `$HOME` is never exposed and parallel workers don't contend for lock files. Sign in once with `./scripts/podman-agent.sh --login` (add `--cli claude` for Claude).
- **Orchestration & Live Monitoring:** each worker runs in its own [Herdr](https://herdr.dev) pane/tab. Non-interactive runs stream live tool calls and responses through the standalone `herdr-agent-monitor` project (`~/Work/herdr-agent-monitor`, configurable via `HERDR_MONITOR_HOME` and `HERDR_MONITOR_DIR`).

```bash
./scripts/podman-agent.sh --login                              # one-time AGY sign-in
~/Work/herdr-agent-monitor/bin/herdr-monitor.sh --status-dir "$PWD/.tmp/agent-status"
./scripts/podman-agent.sh --name skills-porter --task "Port skills" --prompt-file .tmp/task.md
./scripts/podman-agent.sh --cli claude --interactive           # interactive Claude session
```

Run `./scripts/podman-agent.sh --help` for all options. Use `./scripts/sync-upstream.sh` to refresh `.upstream/` from `danielmiessler/LifeOS` before porting a new version.

## License

MIT. LifeOS © 2025-2026 Daniel Miessler — <https://github.com/danielmiessler/LifeOS>. See [`LICENSE`](LICENSE), [`plugin/LICENSE`](plugin/LICENSE), and [`CREDITS.md`](CREDITS.md).
