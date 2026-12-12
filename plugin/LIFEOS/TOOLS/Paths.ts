/**
 * @version 1.6.3-agy.1
 * Centralized Path Resolution — canonical home is LIFEOS/TOOLS.
 *
 * Adapted for Antigravity (AGY) from Daniel Miessler's LifeOS (danielmiessler/LifeOS).
 * Supports AGY_PLUGIN_ROOT and PLUGIN_ROOT alongside CLAUDE_PLUGIN_ROOT while
 * keeping private user state under LIFEOS_CONFIG_DIR (~/.config/LIFEOS).
 *
 * Moved here from hooks/lib/paths.ts on 2026-09-03 (hooks/lib/paths.ts now
 * re-exports this file). LIFEOS/TOOLS lands at install step 4.5 (DeployCore)
 * while hooks/lib lands at step 7 (InstallHooks), so any TOOLS file that
 * imported the resolver from hooks/lib broke a fresh install between those
 * steps — GenerateKnowledgeSchemaDoc.ts did exactly that after the config-root
 * fix. TOOLS never depends on the hooks tree; hooks may depend on TOOLS.
 * Surfaced by the config-root class reports (public issues #1974 @sabo961,
 * #1968 @bytebyrobert, #1955 @pybe).
 *
 * Root directories:
 * - LIFEOS_DIR (<pluginRoot>/LIFEOS or ~/.claude/LIFEOS) — LifeOS data: MEMORY, Algorithm, Tools, USER
 * - Harness/plugin root (<pluginRoot> or ~/.claude) — settings, skills, hooks, commands, agents
 * - LIFEOS_CONFIG_DIR (~/.config/LIFEOS) — private user config & USER_DATA root
 *
 * Usage:
 *   import { getLifeosDir, getClaudeDir, lifeosPath } from "../../LIFEOS/TOOLS/Paths";  // or "./Paths" inside LIFEOS/TOOLS
 */

import { existsSync, mkdtempSync, realpathSync } from 'fs';
import { homedir, tmpdir, userInfo } from 'os';
import { dirname, join, resolve, sep } from 'path';

function effectiveEnv(): Record<string, string | undefined> {
  const env = process.env;
  if (
    env.AGY_PLUGIN_ROOT ||
    env.PLUGIN_ROOT ||
    env.CLAUDE_PLUGIN_ROOT ||
    env.CLAUDE_CONFIG_DIR ||
    env.LIFEOS_SKILLS_DIR ||
    env.LIFEOS_DIR
  ) {
    return env;
  }
  const selfRoot = resolve(import.meta.dir, '..', '..');
  if (existsSync(join(selfRoot, 'plugin.json')) && existsSync(join(selfRoot, 'hooks.json'))) {
    return { ...env, AGY_PLUGIN_ROOT: selfRoot };
  }
  return env;
}

export function isAgyPluginEnv(env: Record<string, string | undefined>): boolean {
  return Boolean(env.AGY_PLUGIN_ROOT || env.PLUGIN_ROOT || env.LIFEOS_HARNESS === 'agy');
}

/** expandPath against an explicit home directory, for callers that must not read the process's own. */
export function expandPathFrom(path: string, home: string): string {
  return path
    .replace(/^\$HOME(?=\/|$)/, () => home)
    .replace(/^\$\{HOME\}(?=\/|$)/, () => home)
    .replace(/^~(?=\/|$)/, () => home);
}

/**
 * Expand shell variables in a path string
 * Supports: $HOME, ${HOME}, ~
 */
export function expandPath(path: string): string {
  const home = homedir();

  return path
    .replace(/^\$HOME(?=\/|$)/, home)
    .replace(/^\$\{HOME\}(?=\/|$)/, home)
    .replace(/^~(?=\/|$)/, home);
}

/**
 * Get the LifeOS data directory (expanded).
 *
 * Priority:
 *   1. AGY_PLUGIN_ROOT / PLUGIN_ROOT / CLAUDE_PLUGIN_ROOT (plugin install) → <root>/LIFEOS
 *   2. LIFEOS_DIR env var (expanded)
 *   3. ~/.claude/LIFEOS  (live default — byte-identical to pre-plugin behavior)
 *
 * The plugin-root guard MUST precede the LIFEOS_DIR check: in a packed
 * plugin, the launcher may export LIFEOS_DIR equal to the plugin root (the flattened
 * harness root), so trusting LIFEOS_DIR first would drop the trailing /LIFEOS
 * segment and mis-resolve lifeosPath() to ROOT/MEMORY instead of ROOT/LIFEOS/MEMORY.
 * Resolving via claudeDirFor() + 'LIFEOS' keeps the live ~/.claude/LIFEOS →
 * plugin ${ROOT}/LIFEOS mapping that the packer's ~/.claude/ → ${LIFEOS_DIR} rewrite assumes.
 */
export function getLifeosDir(): string {
  return lifeosDirFor(effectiveEnv(), homedir());
}

/** getLifeosDir against an explicit environment and home, for callers (and tests) that must not read process.env. */
export function lifeosDirFor(env: Record<string, string | undefined>, home: string): string {
  const pluginRoot = env.AGY_PLUGIN_ROOT || env.PLUGIN_ROOT || env.CLAUDE_PLUGIN_ROOT;
  if (pluginRoot) {
    return join(claudeDirFor(env, home), 'LIFEOS');
  }

  // CLAUDE_CONFIG_DIR outranks LIFEOS_DIR deliberately. Isolating the config
  // root is the explicit act of separating profiles; LIFEOS_DIR's job is
  // relocating LIFEOS *within* an install. With the old order, a shell that
  // exports LIFEOS_DIR (the default dev setup does) sent every isolated
  // install's writes back into the home profile — the same cross-profile leak
  // as discussion #1900 finding 2, wearing a different env var. Caught by
  // probe, not by report: the first fix here still wrote to ~/.claude.
  const envLifeosDir = env.LIFEOS_DIR;

  // LIFEOS_SKILLS_DIR is the same kind of isolation signal as CLAUDE_CONFIG_DIR
  // (install.sh's only root marker), so it gets the same precedence over
  // LIFEOS_DIR — otherwise a dev shell exporting LIFEOS_DIR would split one
  // install across two profiles (public issue #1968, @bytebyrobert).
  if (envLifeosDir && !env.CLAUDE_CONFIG_DIR && !env.LIFEOS_SKILLS_DIR) {
    return expandPathFrom(envLifeosDir, home);
  }

  // Derive from claudeDirFor(env, home) rather than re-deriving homedir here, so
  // CLAUDE_CONFIG_DIR is honored in exactly one place (public issue #1665).
  return join(claudeDirFor(env, home), 'LIFEOS');
}

/**
 * Get the harness / plugin home directory.
 *
 * Plugin install: AGY_PLUGIN_ROOT, PLUGIN_ROOT, or CLAUDE_PLUGIN_ROOT is the
 * flattened plugin root that plays the live ~/.claude role (skills/ and hooks/
 * sit directly under it, matching live .claude/skills and .claude/hooks).
 * Live default: ~/.claude — byte-identical to pre-plugin behavior, since all
 * plugin root env vars are unset on a normal install.
 */
export function getClaudeDir(): string {
  return claudeDirFor(effectiveEnv(), homedir());
}

/** The default Claude home under a given home directory, before any override. */
export function defaultClaudeDir(home: string): string {
  return join(home, '.claude');
}

/** getClaudeDir against an explicit environment and home, for callers (and tests) that must not read process.env. */
export function claudeDirFor(env: Record<string, string | undefined>, home: string): string {
  const pluginRoot = env.AGY_PLUGIN_ROOT || env.PLUGIN_ROOT || env.CLAUDE_PLUGIN_ROOT;

  if (pluginRoot) {
    return expandPathFrom(pluginRoot, home);
  }

  // Isolated/project-scoped installs set CLAUDE_CONFIG_DIR. Install-time tooling
  // honored it; this resolver did not, so every hook that routes through here
  // wrote into ~/.claude regardless — the seam both #1665 and #1584 need, and
  // the reason a scratch profile could touch the default one
  // (public issues #1665 @rogdex24, #1584 @ramazanpolat, #1896 @maer).
  const configDir = env.CLAUDE_CONFIG_DIR;

  if (configDir) {
    return expandPathFrom(configDir, home);
  }

  // install.sh derives the config root as dirname(LIFEOS_SKILLS_DIR) and never
  // exports CLAUDE_CONFIG_DIR, so an install placed via LIFEOS_SKILLS_DIR alone
  // had every runtime path (and Doctor) resolving back to ~/.claude
  // (public issue #1968, @bytebyrobert). Below CLAUDE_CONFIG_DIR by design.
  const skillsDir = env.LIFEOS_SKILLS_DIR;

  if (skillsDir) {
    return dirname(expandPathFrom(skillsDir, home));
  }

  return defaultClaudeDir(home);
}

/**
 * Get the settings.json path (lives in Claude home)
 */
export function getSettingsPath(): string {
  return join(getClaudeDir(), 'settings.json');
}

/**
 * Get the authoritative .env path (~/.claude/.env).
 * All credentials live here; LIFEOS/.env is deprecated.
 */
export function getEnvPath(): string {
  return envPathFor(effectiveEnv(), homedir());
}

/** Pure .env resolver against an explicit environment and home. */
export function envPathFor(env: Record<string, string | undefined>, home: string): string {
  if (env.CLAUDE_CONFIG_DIR || env.LIFEOS_SKILLS_DIR) {
    return join(claudeDirFor(env, home), '.env');
  }
  if (isAgyPluginEnv(env) || env.LIFEOS_CONFIG_DIR) {
    return join(lifeosConfigDirFor(env, home), '.env');
  }
  return join(claudeDirFor(env, home), '.env');
}

/**
 * Get the private USER data directory.
 * Under AGY (or when LIFEOS_CONFIG_DIR is set without CLAUDE_CONFIG_DIR/LIFEOS_SKILLS_DIR),
 * resolves to ${LIFEOS_CONFIG_DIR:-~/.config/LIFEOS}/USER.
 */
export function getUserDir(): string {
  return userDirFor(effectiveEnv(), homedir());
}

/** Pure USER directory resolver against an explicit environment and home. */
export function userDirFor(env: Record<string, string | undefined>, home: string): string {
  if (env.CLAUDE_CONFIG_DIR || env.LIFEOS_SKILLS_DIR) {
    return join(lifeosDirFor(env, home), 'USER');
  }
  if (isAgyPluginEnv(env) || env.LIFEOS_CONFIG_DIR) {
    return join(lifeosConfigDirFor(env, home), 'USER');
  }
  return join(lifeosDirFor(env, home), 'USER');
}

/**
 * Get a path relative to LIFEOS_DIR (routing USER paths to getUserDir()).
 */
export function lifeosPath(...segments: string[]): string {
  const rel = join(...segments);
  if (rel === 'USER' || rel.startsWith('USER' + sep)) {
    const rest = rel.slice('USER'.length).replace(/^[/\\]+/, '');
    return rest ? join(getUserDir(), rest) : getUserDir();
  }
  if (rel === OBSERVABILITY_REL || rel.startsWith(OBSERVABILITY_REL + sep)) {
    const testDir = testObservabilityDir();
    if (testDir) return join(testDir, rel.slice(OBSERVABILITY_REL.length));
  }
  return join(getLifeosDir(), ...segments);
}

const OBSERVABILITY_REL = join('MEMORY', 'OBSERVABILITY');

/**
 * Under `bun test`, an OBSERVABILITY path that resolves into the live install goes to one temp dir
 * for the whole test run instead (2026-10-09: judge.test.ts wrote rows into the live assay.jsonl and
 * eval-judge read as 100% errors). A test that isolated its root keeps that root. The dir is shared
 * through LIFEOS_TEST_OBSERVABILITY_DIR so hooks a test spawns write beside it. Same rule as OutputLedger.
 */
function testObservabilityDir(): string | null {
  if (process.env.NODE_ENV !== 'test') return null;
  if (realOr(getLifeosDir()) !== realOr(join(userInfo().homedir, '.claude', 'LIFEOS'))) return null;
  return process.env.LIFEOS_TEST_OBSERVABILITY_DIR ??= mkdtempSync(join(tmpdir(), 'lifeos-obs-test-'));
}

function realOr(p: string): string {
  try { return realpathSync(p); } catch { return p; }
}

/**
 * The Assay skill's USER folder under a LIFEOS root. The skill was named Evals until
 * 2026-09-28 and the install overlay never moves USER data, so a USER tree that
 * predates the rename keeps working from its old folder until the principal moves it.
 */
export function assayUserDir(lifeosDir: string = getLifeosDir()): string {
  const skills = join(lifeosDir, 'USER', 'CUSTOMIZATIONS', 'SKILLS');
  const current = join(skills, 'Assay');
  const legacy = join(skills, 'Evals');
  return !existsSync(current) && existsSync(legacy) ? legacy : current;
}

/**
 * Get the hooks directory (lives in Claude home)
 */
export function getHooksDir(): string {
  return join(getClaudeDir(), 'hooks');
}

/**
 * Get the skills directory (lives in Claude home)
 */
export function getSkillsDir(): string {
  return join(getClaudeDir(), 'skills');
}

/**
 * Get the private LifeOS config directory (LIFEOS_CONFIG_DIR or ~/.config/LIFEOS).
 */
export function getLifeosConfigDir(): string {
  return lifeosConfigDirFor(process.env, homedir());
}

/** getLifeosConfigDir against an explicit environment and home. */
export function lifeosConfigDirFor(env: Record<string, string | undefined>, home: string): string {
  const configDir = env.LIFEOS_CONFIG_DIR;
  if (configDir) {
    return expandPathFrom(configDir, home);
  }
  return join(home, '.config', 'LIFEOS');
}

/**
 * Get the MEMORY directory
 */
export function getMemoryDir(): string {
  return lifeosPath('MEMORY');
}
