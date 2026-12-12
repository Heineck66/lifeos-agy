# LifeOS for Antigravity

<img src="assets/logo.svg" alt="LifeOS" width="96" height="96" align="right">

**LifeOS** — the Life Operating System — is created by **[Daniel Miessler](https://danielmiessler.com)**: <https://github.com/danielmiessler/LifeOS> (MIT). This plugin packages LifeOS **8.761.0** for [Antigravity (AGY)](https://antigravity.google). All philosophy, TELOS, the Algorithm, documentation, skills, agent personas, and hook logic are Daniel Miessler's work; this adaptation only changes packaging, paths, and frontmatter. See [`LICENSE`](LICENSE) and the repository's `CREDITS.md`.

LifeOS is an intent engineering harness: it captures what you are ultimately trying to achieve (TELOS), conveys that intent to your AI on every task, and verifies output against it — moving you from current state to ideal state.

## What's bundled

| Component | Path | Notes |
| --- | --- | --- |
| Manifest | `plugin.json` | AGY `v1` plugin schema |
| Rules | `rules/AGENTS.md` | Routing table adapted from upstream `CLAUDE.template.md` (< 24 KB) |
| Agents | `agents/*.md` | 13 kebab-case AGY subagents (`opus`, `sonnet`, `haiku`, `fable`, `sol`, `astra`, `argon`, `grok`, four researchers, `socrates`) |
| Skills | `skills/<kebab-name>/SKILL.md` | Upstream LifeOS skills in AGY skill format |
| Hooks | `hooks.json` → `hooks/agy-bridge.ts` | Maps AGY lifecycle events to LifeOS hooks |
| System | `LIFEOS/` | System prompt, Algorithm, documentation, tools, `USER_TEMPLATE/` |

## Setup

```bash
agy plugin validate --strict ./plugin
agy plugin install ./plugin
./scripts/scaffold-user.sh        # from the lifeos-agy repo root
```

Your private data lives **outside** the plugin, in `${LIFEOS_CONFIG_DIR:-~/.config/LIFEOS}/USER/` (and secrets in `${LIFEOS_CONFIG_DIR:-~/.config/LIFEOS}/.env`). The scaffold script copies `LIFEOS/USER_TEMPLATE/` there without ever overwriting existing files. After filling in TELOS and the identity files, uncomment the identity block in `rules/AGENTS.md`. Note: `USER/CONFIG/inference-vendor.json` only governs standalone background script inference (`Inference.ts`); interactive sessions run natively on AGY.

## Hooks

`hooks.json` registers AGY's `SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, and `Stop` events and routes them through `hooks/agy-bridge.ts`, which translates the AGY hook contract to and from the upstream LifeOS hook scripts in `hooks/`. See [`hooks.json`](hooks.json) for the mapping and `LIFEOS/DOCUMENTATION/Hooks/HookSystem.md` for what each hook does.

## Credits

LifeOS © 2025-2026 Daniel Miessler — <https://github.com/danielmiessler/LifeOS> — MIT License. Website: <https://ourlifeos.ai>.
