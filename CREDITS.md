# Credits & Attribution

**lifeos-agy** is an Antigravity (AGY) plugin adaptation of **LifeOS**, originally created and maintained by **Daniel Miessler**.

- **Original Project**: [danielmiessler/LifeOS](https://github.com/danielmiessler/LifeOS)
- **Original Author**: Daniel Miessler
- **Original License**: MIT License (see [LICENSE](LICENSE))
- **Upstream Version**: `8.761.0`
- **Upstream Commit**: `94bd8f25a2d4375f7e98be17b3a87acee3691be5`

## What Was Adapted for AGY

All core LifeOS philosophy, TELOS, Algorithm, documentation, skills, agent personas, and hook logic come from Daniel Miessler's upstream LifeOS project. This repository packages them as a native Antigravity (AGY) plugin (`plugin/`) with:

- `plugin/plugin.json` manifest conforming to `https://antigravity.google/schemas/v1/plugin.json`.
- `plugin/hooks/agy-bridge.ts` and `plugin/hooks.json` translating AGY lifecycle hook contracts (`SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `Stop`) to/from LifeOS hooks.
- `plugin/LIFEOS/TOOLS/Paths.ts` updated to support `AGY_PLUGIN_ROOT` and `PLUGIN_ROOT` while keeping private user state under `~/.config/LIFEOS/USER/`.
- `plugin/rules/AGENTS.md` adapted from `CLAUDE.template.md` within AGY's 24 KB per-file rule cap.
- `plugin/agents/*.md` and `plugin/skills/*` adapted to AGY frontmatter and tool conventions.
