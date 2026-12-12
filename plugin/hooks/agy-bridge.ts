#!/usr/bin/env bun
/**
 * agy-bridge.ts — Antigravity (AGY) <-> LifeOS Lifecycle Hook Bridge
 *
 * Adapted for Antigravity (AGY) from Daniel Miessler's LifeOS (danielmiessler/LifeOS).
 *
 * Translates AGY plugin lifecycle hook stdin/stdout contracts (camelCase) to and from
 * LifeOS hooks (Claude Code snake_case format), manages per-turn deduplication for
 * PreInvocation -> UserPromptSubmit, enforces the Stop continuationActive loop-breaker,
 * and spawns async/observability hooks detached so AGY's synchronous hook loop never stalls.
 *
 * CLI usage:
 *   bun ./hooks/agy-bridge.ts <SessionStart|PreInvocation|PreToolUse|PostToolUse|Stop>
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export type AgyEventName =
  | 'SessionStart'
  | 'PreInvocation'
  | 'PreToolUse'
  | 'PostToolUse'
  | 'Stop';

export interface AgyToolCall {
  id?: string;
  name: string;
  args?: Record<string, unknown>;
}

export interface AgyHookInput {
  conversationId?: string;
  workspacePaths?: string[];
  transcriptPath?: string;
  artifactDirectoryPath?: string;
  modelName?: string;
  lastUserInput?: string;
  hookEventName?: string;
  cwd?: string;
  // PreInvocation
  invocationNum?: number;
  initialNumSteps?: number;
  // PreToolUse / PostToolUse
  toolCall?: AgyToolCall;
  stepIdx?: number;
  toolResponse?: unknown;
  error?: unknown;
  // Stop
  executionNum?: number;
  terminationReason?: string;
  fullyIdle?: boolean;
  continuationActive?: boolean;
  lastAssistantMessage?: string;
  [key: string]: unknown;
}

export interface TranslatedToolCall {
  tool_name: string;
  tool_input: Record<string, unknown>;
}

export interface ClaudeHookPayload {
  session_id: string;
  transcript_path: string;
  cwd: string;
  hook_event_name: string;
  model?: string;
  prompt?: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  tool_use_id?: string;
  tool_response?: unknown;
  error?: unknown;
  stop_hook_active?: boolean;
  last_assistant_message?: string;
  termination_reason?: string;
}

export interface HookRunResult {
  hook: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  timedOut?: boolean;
  security?: boolean;
}

export type AgyHookOutput =
  | Record<string, never>
  | { injectSteps: Array<{ systemMessage: { systemMessage: string } }> }
  | { decision: 'allow' }
  | { decision: 'deny'; reason: string }
  | { decision: 'continue'; reason: string };

export interface HookSpec {
  /** Path relative to plugin root (e.g. 'hooks/LoadContext.hook.ts' or 'LIFEOS/TOOLS/FreshnessCache.ts') */
  relPath: string;
  /** Optional CLI args passed after the script path */
  args?: string[];
  /** Timeout in milliseconds for synchronous hooks */
  timeoutMs: number;
  /** If true, run detached in the background (skipped when LIFEOS_AGY_DISABLE_ASYNC=1) */
  async?: boolean;
  /** Optional translated Claude tool_name matcher (exact match or list) */
  toolMatch?: string[];
  /** Override hook_event_name sent to this specific LifeOS hook */
  claudeEvent?: string;
  /** Security hook — fail-closed if exitCode === 2 or internal security failure */
  security?: boolean;
}

const VALID_EVENTS = new Set<AgyEventName>([
  'SessionStart',
  'PreInvocation',
  'PreToolUse',
  'PostToolUse',
  'Stop',
]);

/**
 * Resolve the plugin root directory (`<repo>/plugin` or `~/.gemini/config/plugins/lifeos`).
 */
export function resolvePluginRoot(): string {
  return resolve(import.meta.dir, '..');
}

/**
 * Build the child process environment for LifeOS hooks.
 */
export function buildChildEnv(
  baseEnv: Record<string, string | undefined> = process.env,
  pluginRoot: string = resolvePluginRoot(),
  home: string = homedir(),
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(baseEnv)) {
    if (v !== undefined) env[k] = v;
  }
  env.PLUGIN_ROOT = pluginRoot;
  env.AGY_PLUGIN_ROOT = pluginRoot;
  env.CLAUDE_PLUGIN_ROOT = pluginRoot;
  env.LIFEOS_DIR = join(pluginRoot, 'LIFEOS');
  env.LIFEOS_CONFIG_DIR = baseEnv.LIFEOS_CONFIG_DIR || join(home, '.config', 'LIFEOS');
  env.LIFEOS_HARNESS = baseEnv.LIFEOS_HARNESS || 'agy';
  return env;
}

/**
 * Translate an AGY tool call (`{ name, args }`) to Claude Code `{ tool_name, tool_input }`.
 */
export function translateToolCall(toolCall?: AgyToolCall): TranslatedToolCall {
  if (!toolCall || !toolCall.name) {
    return { tool_name: '', tool_input: {} };
  }
  const args = (toolCall.args && typeof toolCall.args === 'object' ? toolCall.args : {}) as Record<string, unknown>;

  switch (toolCall.name) {
    case 'run_command': {
      const command = args.CommandLine ?? args.command ?? '';
      return {
        tool_name: 'Bash',
        tool_input: {
          ...args,
          command: typeof command === 'string' ? command : String(command),
        },
      };
    }
    case 'read_file': {
      const filePath = args.Path ?? args.path ?? args.file_path ?? '';
      const tool_input: Record<string, unknown> = {
        ...args,
        file_path: typeof filePath === 'string' ? filePath : String(filePath),
      };
      if (args.StartLine !== undefined) tool_input.offset = args.StartLine;
      if (args.EndLine !== undefined) tool_input.limit = args.EndLine;
      return { tool_name: 'Read', tool_input };
    }
    case 'edit_file': {
      const filePath = args.Path ?? args.path ?? args.file_path ?? '';
      const oldString = args.Target ?? args.old_string ?? '';
      const newString = args.Replacement ?? args.new_string ?? '';
      const tool_input: Record<string, unknown> = {
        ...args,
        file_path: typeof filePath === 'string' ? filePath : String(filePath),
        old_string: typeof oldString === 'string' ? oldString : String(oldString),
        new_string: typeof newString === 'string' ? newString : String(newString),
      };
      if (Array.isArray(args.Edits)) tool_input.edits = args.Edits;
      return { tool_name: 'Edit', tool_input };
    }
    case 'write_file': {
      const filePath = args.Path ?? args.path ?? args.file_path ?? '';
      const content = args.Content ?? args.content ?? '';
      return {
        tool_name: 'Write',
        tool_input: {
          ...args,
          file_path: typeof filePath === 'string' ? filePath : String(filePath),
          content: typeof content === 'string' ? content : String(content),
        },
      };
    }
    case 'invoke_subagent': {
      const subagentType = args.TypeName ?? args.subagent_type ?? '';
      const description = args.Role ?? args.description ?? '';
      const prompt = args.Prompt ?? args.prompt ?? '';
      const model = args.Model ?? args.model;
      const tool_input: Record<string, unknown> = {
        ...args,
        subagent_type: typeof subagentType === 'string' ? subagentType : String(subagentType),
        description: typeof description === 'string' ? description : String(description),
        prompt: typeof prompt === 'string' ? prompt : String(prompt),
      };
      if (model !== undefined && model !== null && model !== '') {
        tool_input.model = typeof model === 'string' ? model : String(model);
      }
      return { tool_name: 'Agent', tool_input };
    }
    case 'ask_question': {
      const questions = args.questions ?? args.Questions ?? [];
      return {
        tool_name: 'AskUserQuestion',
        tool_input: {
          ...args,
          questions,
        },
      };
    }
    default:
      return {
        tool_name: toolCall.name,
        tool_input: { ...args },
      };
  }
}

/**
 * Map an AGY event name to its primary Claude Code hook_event_name.
 */
export function mapEventToClaude(event: AgyEventName): string {
  switch (event) {
    case 'SessionStart':
      return 'SessionStart';
    case 'PreInvocation':
      return 'UserPromptSubmit';
    case 'PreToolUse':
      return 'PreToolUse';
    case 'PostToolUse':
      return 'PostToolUse';
    case 'Stop':
      return 'Stop';
  }
}

/**
 * Convert an AGY camelCase hook input payload into Claude Code's snake_case payload.
 */
export function toClaudePayload(
  event: AgyEventName,
  input: AgyHookInput,
  claudeEventOverride?: string,
): ClaudeHookPayload {
  const claudeEvent = claudeEventOverride ?? mapEventToClaude(event);
  const cwd =
    (typeof input.cwd === 'string' && input.cwd) ||
    (Array.isArray(input.workspacePaths) && typeof input.workspacePaths[0] === 'string' && input.workspacePaths[0]) ||
    process.cwd();

  const payload: ClaudeHookPayload = {
    session_id: typeof input.conversationId === 'string' ? input.conversationId : '',
    transcript_path: typeof input.transcriptPath === 'string' ? input.transcriptPath : '',
    cwd,
    hook_event_name: claudeEvent,
  };

  if (typeof input.modelName === 'string' && input.modelName.trim()) {
    payload.model = input.modelName.trim();
  }

  if (event === 'PreInvocation' || claudeEvent === 'UserPromptSubmit') {
    payload.prompt = typeof input.lastUserInput === 'string' ? input.lastUserInput : '';
  }

  if (
    event === 'PreToolUse' ||
    event === 'PostToolUse' ||
    claudeEvent === 'PostToolUseFailure'
  ) {
    const translated = translateToolCall(input.toolCall);
    payload.tool_name = translated.tool_name;
    payload.tool_input = translated.tool_input;
    payload.tool_use_id = typeof input.toolCall?.id === 'string' ? input.toolCall.id : '';

    if (event === 'PostToolUse' || claudeEvent === 'PostToolUseFailure') {
      if (input.toolResponse !== undefined) {
        payload.tool_response = input.toolResponse;
      } else if (input.error !== undefined && input.error !== null && input.error !== '') {
        payload.tool_response = { error: input.error };
      } else {
        payload.tool_response = {};
      }
      if (input.error !== undefined && input.error !== null && input.error !== '') {
        payload.error = input.error;
      }
    }
  }

  if (event === 'Stop' || claudeEvent === 'StopFailure') {
    payload.stop_hook_active = Boolean(input.continuationActive);
    if (typeof input.lastAssistantMessage === 'string') {
      payload.last_assistant_message = input.lastAssistantMessage;
    }
    if (typeof input.terminationReason === 'string') {
      payload.termination_reason = input.terminationReason;
    }
    if (input.error !== undefined && input.error !== null && input.error !== '') {
      payload.error = input.error;
    }
  }

  return payload;
}

/**
 * Deduplicate PreInvocation -> UserPromptSubmit per (conversationId, lastUserInput).
 *
 * Returns `true` if this exact `(conversationId, lastUserInput)` pair has already run
 * (meaning UserPromptSubmit hooks should be skipped on subsequent model calls in the
 * same tool loop). Returns `false` and updates the marker file when a new turn begins.
 */
export function shouldSkipTurnDedup(
  conversationId: string | undefined,
  lastUserInput: string | undefined,
  markerDir: string = process.env.LIFEOS_AGY_TURN_DIR || tmpdir(),
): boolean {
  const convKey = conversationId && conversationId.trim() ? conversationId.trim() : 'default';
  const convHash = createHash('sha256').update(convKey).digest('hex').slice(0, 16);
  const promptHash = createHash('sha256').update(String(lastUserInput ?? '')).digest('hex');
  const markerPath = join(markerDir, `lifeos-agy-turn-${convHash}.json`);

  try {
    if (existsSync(markerPath)) {
      const existing = JSON.parse(readFileSync(markerPath, 'utf-8')) as {
        promptHash?: string;
      };
      if (existing?.promptHash === promptHash) {
        return true;
      }
    }
  } catch {
    // Corrupted or unreadable marker — treat as a fresh turn and overwrite below
  }

  try {
    mkdirSync(markerDir, { recursive: true });
    writeFileSync(
      markerPath,
      JSON.stringify({
        conversationId: convKey,
        promptHash,
        updatedAt: new Date().toISOString(),
      }),
      { mode: 0o600 },
    );
  } catch (err) {
    console.error(`[agy-bridge] Failed to write turn dedup marker: ${err}`);
  }

  return false;
}

/**
 * Attempt to parse a hook's stdout as JSON; returns null if stdout is empty or plain text.
 */
function tryParseJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
    return null;
  }
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Extract model-injectable context text from a single LifeOS hook's stdout.
 * Supports:
 * - JSON `hookSpecificOutput.additionalContext`
 * - JSON `additionalContext`
 * - JSON `systemMessage`
 * - Plain text stdout (e.g., `<system-reminder>`, `<time-now>`, `<lifeos-memory>`)
 */
export function extractContextFromStdout(stdout: string): string | null {
  const trimmed = stdout.trim();
  if (!trimmed) return null;

  const parsed = tryParseJsonObject(trimmed);
  if (parsed) {
    const parts: string[] = [];
    const hso = parsed.hookSpecificOutput as Record<string, unknown> | undefined;
    if (hso && typeof hso.additionalContext === 'string' && hso.additionalContext.trim()) {
      parts.push(hso.additionalContext.trim());
    }
    if (typeof parsed.additionalContext === 'string' && parsed.additionalContext.trim()) {
      parts.push(parsed.additionalContext.trim());
    }
    if (typeof parsed.systemMessage === 'string' && parsed.systemMessage.trim()) {
      parts.push(parsed.systemMessage.trim());
    }
    return parts.length > 0 ? parts.join('\n\n') : null;
  }

  return trimmed;
}

/**
 * Aggregate outputs from one or more LifeOS hooks into the AGY stdout contract
 * for the given AGY lifecycle event.
 */
export function mapHookOutputToAgy(
  event: AgyEventName,
  results: HookRunResult[],
): AgyHookOutput {
  if (event === 'PostToolUse') {
    return {};
  }

  if (event === 'PreToolUse') {
    for (const res of results) {
      const parsed = tryParseJsonObject(res.stdout);
      const hso = parsed?.hookSpecificOutput as Record<string, unknown> | undefined;

      // Explicit exit code 2 (Claude Code PreToolUse deny contract, e.g. TextingGuard)
      if (res.exitCode === 2) {
        const reason =
          (typeof parsed?.reason === 'string' && parsed.reason.trim()) ||
          (typeof hso?.permissionDecisionReason === 'string' && hso.permissionDecisionReason.trim()) ||
          res.stderr.trim() ||
          res.stdout.trim() ||
          `Denied by LifeOS hook (${res.hook})`;
        return { decision: 'deny', reason };
      }

      if (parsed) {
        if (parsed.decision === 'block' || parsed.decision === 'deny') {
          const reason =
            (typeof parsed.reason === 'string' && parsed.reason.trim()) ||
            (typeof parsed.message === 'string' && parsed.message.trim()) ||
            `Denied by LifeOS hook (${res.hook})`;
          return { decision: 'deny', reason };
        }
        if (hso?.permissionDecision === 'deny') {
          const reason =
            (typeof hso.permissionDecisionReason === 'string' && hso.permissionDecisionReason.trim()) ||
            (typeof parsed.reason === 'string' && parsed.reason.trim()) ||
            `Denied by LifeOS hook (${res.hook})`;
          return { decision: 'deny', reason };
        }
      }
    }
    return { decision: 'allow' };
  }

  if (event === 'Stop') {
    for (const res of results) {
      const parsed = tryParseJsonObject(res.stdout);

      if (res.exitCode === 2) {
        const reason =
          (typeof parsed?.reason === 'string' && parsed.reason.trim()) ||
          res.stderr.trim() ||
          res.stdout.trim() ||
          `Stop blocked by LifeOS hook (${res.hook})`;
        return { decision: 'continue', reason };
      }

      if (parsed && parsed.decision === 'block') {
        const reason =
          (typeof parsed.reason === 'string' && parsed.reason.trim()) ||
          (typeof parsed.message === 'string' && parsed.message.trim()) ||
          `Stop blocked by LifeOS hook (${res.hook})`;
        return { decision: 'continue', reason };
      }
    }
    return {};
  }

  // SessionStart & PreInvocation: aggregate injectable context into injectSteps
  const contexts: string[] = [];
  for (const res of results) {
    const ctx = extractContextFromStdout(res.stdout);
    if (ctx) contexts.push(ctx);
  }

  if (contexts.length === 0) {
    return {};
  }

  return {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: contexts.join('\n\n'),
        },
      },
    ],
  };
}

/**
 * Determine which LifeOS hooks run for a given AGY event and input.
 *
 * Intentionally skipped upstream hooks (documented in MAPPING.md):
 * - HookHealer.hook.ts, SettingsBackport.ts, MergeSettings.ts (mutate ~/.claude/settings.json)
 * - KittyEnvPersist.hook.ts (Kitty terminal-specific session bootstrap)
 * - SessionTitle.hook.ts (emits Claude Code-only hookSpecificOutput.sessionTitle)
 * - SubagentGitSandbox.hook.ts (unregistered upstream; relies on macOS sandbox-exec + updatedInput)
 */
export function selectHooksForEvent(
  event: AgyEventName,
  input: AgyHookInput,
  env: Record<string, string | undefined> = process.env,
): HookSpec[] {
  const hasError =
    input.error !== undefined &&
    input.error !== null &&
    (typeof input.error !== 'string' || input.error.trim().length > 0);

  switch (event) {
    case 'SessionStart':
      return [
        { relPath: 'hooks/LoadContext.hook.ts', timeoutMs: 8000 },
        { relPath: 'LIFEOS/TOOLS/FreshnessCache.ts', args: ['--quiet'], timeoutMs: 5000, async: true },
      ];

    case 'PreInvocation':
      return [
        // Sync prompt-context hooks (run in parallel with bounded timeouts)
        { relPath: 'hooks/TimeContext.hook.ts', timeoutMs: 4000 },
        { relPath: 'hooks/MemoryTurnStart.hook.ts', timeoutMs: 6000 },
        { relPath: 'hooks/VersionDrift.hook.ts', timeoutMs: 4000 },
        { relPath: 'hooks/DriftReminder.hook.ts', timeoutMs: 4000 },
        { relPath: 'hooks/AlgorithmNudge.hook.ts', timeoutMs: 4000 },
        { relPath: 'hooks/VoiceMode.hook.ts', timeoutMs: 3000 },
        { relPath: 'hooks/ModelDriftGuard.hook.ts', timeoutMs: 4000 },
        // Async background prompt hooks (detached)
        { relPath: 'hooks/PromptProcessing.hook.ts', timeoutMs: 30000, async: true },
        { relPath: 'hooks/SatisfactionCapture.hook.ts', timeoutMs: 20000, async: true },
        { relPath: 'hooks/TurnRecord.hook.ts', timeoutMs: 15000, async: true },
      ];

    case 'PreToolUse': {
      const translated = translateToolCall(input.toolCall);
      const hooks: HookSpec[] = [];

      // Security boundary: run TextingGuard whenever either texting env var is present
      // (so half-configured environments still fail-closed with exit 2).
      if (env.LIFEOS_TEXTING_SESSION || env.LIFEOS_TEXTING_STATE) {
        hooks.push({
          relPath: 'hooks/TextingGuard.hook.ts',
          timeoutMs: 10000,
          security: true,
        });
      }

      if (translated.tool_name === 'Agent') {
        hooks.push({
          relPath: 'hooks/AgentInvocation.hook.ts',
          timeoutMs: 4000,
          toolMatch: ['Agent'],
        });
      }

      if (translated.tool_name === 'AskUserQuestion' && env.KITTY_LISTEN_ON) {
        hooks.push({
          relPath: 'hooks/TabState.hook.ts',
          timeoutMs: 3000,
          toolMatch: ['AskUserQuestion'],
          async: true,
        });
      }

      return hooks;
    }

    case 'PostToolUse': {
      const translated = translateToolCall(input.toolCall);
      const hooks: HookSpec[] = [];

      if (hasError) {
        // Upstream PostToolUseFailure hooks
        hooks.push({
          relPath: 'hooks/AlgorithmNudge.hook.ts',
          timeoutMs: 4000,
          claudeEvent: 'PostToolUseFailure',
        });
        hooks.push({
          relPath: 'hooks/EventLogger.hook.ts',
          timeoutMs: 5000,
          claudeEvent: 'PostToolUseFailure',
          async: true,
        });
        return hooks;
      }

      if (translated.tool_name === 'Agent') {
        hooks.push({
          relPath: 'hooks/AgentInvocation.hook.ts',
          timeoutMs: 4000,
          toolMatch: ['Agent'],
        });
      }

      if (translated.tool_name === 'AskUserQuestion' && env.KITTY_LISTEN_ON) {
        hooks.push({
          relPath: 'hooks/TabState.hook.ts',
          timeoutMs: 3000,
          toolMatch: ['AskUserQuestion'],
          async: true,
        });
      }

      // Catchall sync observer (runs AlgorithmNudge, SystemChangeSurface, ISASync,
      // CheckpointPerISC, AtlasEventCapture, KnowledgeWriteGuard)
      hooks.push({
        relPath: 'hooks/PostToolObserver.hook.ts',
        timeoutMs: 15000,
      });

      // Catchall async observability logger
      hooks.push({
        relPath: 'hooks/EventLogger.hook.ts',
        timeoutMs: 5000,
        async: true,
      });

      return hooks;
    }

    case 'Stop': {
      const hooks: HookSpec[] = [];

      if (hasError) {
        // Upstream StopFailure hooks
        hooks.push({
          relPath: 'hooks/EventLogger.hook.ts',
          timeoutMs: 5000,
          claudeEvent: 'StopFailure',
          async: true,
        });
        hooks.push({
          relPath: 'hooks/TabState.hook.ts',
          timeoutMs: 5000,
          claudeEvent: 'StopFailure',
          async: true,
        });
      }

      // Sync Stop hooks (in upstream registration order)
      hooks.push(
        { relPath: 'hooks/LastResponseCache.hook.ts', timeoutMs: 4000 },
        { relPath: 'hooks/ISARenderOnStop.hook.ts', timeoutMs: 3000 },
        { relPath: 'hooks/StopGates.hook.ts', timeoutMs: 10000 },
        { relPath: 'hooks/MemoryReviewFire.hook.ts', timeoutMs: 4000 },
        { relPath: 'hooks/TurnOutcome.hook.ts', timeoutMs: 4000 },
      );

      // Async Stop hooks (detached)
      hooks.push(
        { relPath: 'hooks/TabState.hook.ts', timeoutMs: 5000, async: true },
        { relPath: 'hooks/VoiceCompletion.hook.ts', timeoutMs: 10000, async: true },
        { relPath: 'hooks/MemoryHealthGate.hook.ts', timeoutMs: 15000, async: true },
        { relPath: 'hooks/VigilTaskSummary.hook.ts', timeoutMs: 15000, async: true },
        { relPath: 'hooks/MemoryIndexRefresh.hook.ts', timeoutMs: 60000, async: true },
        { relPath: 'hooks/MicroIntegrity.hook.ts', timeoutMs: 180000, async: true },
        { relPath: 'hooks/BlockerText.hook.ts', timeoutMs: 10000, async: true },
      );

      return hooks;
    }
  }
}

/**
 * Spawn a single synchronous LifeOS hook with a bounded timeout and capture its output.
 */
async function runSyncHook(
  spec: HookSpec,
  stdinJson: string,
  pluginRoot: string,
  childEnv: Record<string, string>,
): Promise<HookRunResult> {
  const scriptPath = join(pluginRoot, spec.relPath);
  if (!existsSync(scriptPath)) {
    console.error(`[agy-bridge] Hook not found, skipping: ${spec.relPath}`);
    return { hook: spec.relPath, exitCode: 0, stdout: '', stderr: '' };
  }

  let timedOut = false;
  try {
    const proc = Bun.spawn(['bun', scriptPath, ...(spec.args ?? [])], {
      cwd: pluginRoot,
      env: childEnv,
      stdin: new Blob([stdinJson]),
      stdout: 'pipe',
      stderr: 'pipe',
    });

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        proc.kill();
      } catch {
        // Already exited
      }
    }, spec.timeoutMs);

    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text().catch(() => ''),
      new Response(proc.stderr).text().catch(() => ''),
      proc.exited.catch(() => 1),
    ]);
    clearTimeout(timer);

    if (timedOut) {
      console.error(`[agy-bridge] Sync hook timed out (${spec.timeoutMs}ms): ${spec.relPath}`);
      if (spec.security) {
        return {
          hook: spec.relPath,
          exitCode: 2,
          stdout: '',
          stderr: `[agy-bridge] Security hook timed out: ${spec.relPath}`,
          timedOut: true,
          security: true,
        };
      }
      return { hook: spec.relPath, exitCode: 0, stdout: '', stderr, timedOut: true };
    }

    if (exitCode !== 0 && exitCode !== 2) {
      console.error(`[agy-bridge] Hook exited ${exitCode} (fail-open): ${spec.relPath}`);
    }

    return {
      hook: spec.relPath,
      exitCode,
      stdout,
      stderr,
      security: spec.security,
    };
  } catch (err) {
    console.error(`[agy-bridge] Failed to execute ${spec.relPath}: ${err}`);
    if (spec.security) {
      return {
        hook: spec.relPath,
        exitCode: 2,
        stdout: '',
        stderr: `[agy-bridge] Security hook error: ${spec.relPath}`,
        security: true,
      };
    }
    return { hook: spec.relPath, exitCode: 0, stdout: '', stderr: String(err) };
  }
}

/**
 * Spawn an async LifeOS hook detached so it never blocks AGY's hook loop.
 * Skipped when `LIFEOS_AGY_DISABLE_ASYNC=1`.
 */
function spawnAsyncHook(
  spec: HookSpec,
  stdinJson: string,
  pluginRoot: string,
  childEnv: Record<string, string>,
): void {
  if (childEnv.LIFEOS_AGY_DISABLE_ASYNC === '1') {
    return;
  }

  const scriptPath = join(pluginRoot, spec.relPath);
  if (!existsSync(scriptPath)) {
    return;
  }

  try {
    const proc = Bun.spawn(['bun', scriptPath, ...(spec.args ?? [])], {
      cwd: pluginRoot,
      env: childEnv,
      stdin: new Blob([stdinJson]),
      stdout: 'ignore',
      stderr: 'ignore',
    });
    proc.unref();
  } catch (err) {
    console.error(`[agy-bridge] Failed to spawn async hook ${spec.relPath}: ${err}`);
  }
}

/**
 * Read all of stdin with a bounded timeout so the bridge never hangs on an open pipe.
 */
async function readStdinSafe(timeoutMs: number = 2000): Promise<string> {
  return new Promise((resolvePromise) => {
    let data = '';
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise(data);
    };
    const timer = setTimeout(finish, timeoutMs);
    process.stdin.on('data', (chunk: Buffer | string) => {
      data += typeof chunk === 'string' ? chunk : chunk.toString('utf-8');
    });
    process.stdin.on('end', finish);
    process.stdin.on('error', finish);
    if (process.stdin.readableEnded) {
      finish();
    }
  });
}

/**
 * Safe fail-open fallback output for a given AGY event.
 */
export function failOpenOutput(event?: AgyEventName): AgyHookOutput {
  if (event === 'PreToolUse') {
    return { decision: 'allow' };
  }
  return {};
}

/**
 * Run the full bridge pipeline for a parsed AGY input and event.
 */
export async function handleEvent(
  event: AgyEventName,
  input: AgyHookInput,
  options: {
    pluginRoot?: string;
    env?: Record<string, string | undefined>;
    markerDir?: string;
  } = {},
): Promise<AgyHookOutput> {
  const pluginRoot = options.pluginRoot ?? resolvePluginRoot();
  const baseEnv = options.env ?? process.env;
  const childEnv = buildChildEnv(baseEnv, pluginRoot);

  // CRITICAL Stop loop-breaker: if continuationActive is true, allow stop immediately.
  if (event === 'Stop' && input.continuationActive === true) {
    return {};
  }

  // PreInvocation deduplication: run UserPromptSubmit hooks only once per (conversationId, lastUserInput).
  if (event === 'PreInvocation') {
    if (shouldSkipTurnDedup(input.conversationId, input.lastUserInput, options.markerDir)) {
      return {};
    }
  }

  const hooks = selectHooksForEvent(event, input, childEnv);
  if (hooks.length === 0) {
    return failOpenOutput(event);
  }

  const syncHooks = hooks.filter((h) => !h.async);
  const asyncHooks = hooks.filter((h) => h.async);

  // Fire-and-forget async hooks first (detached)
  for (const spec of asyncHooks) {
    const payload = toClaudePayload(event, input, spec.claudeEvent);
    spawnAsyncHook(spec, JSON.stringify(payload), pluginRoot, childEnv);
  }

  // Run sync hooks:
  // - PreInvocation sync hooks are independent and run in parallel for low latency.
  // - Stop sync hooks run sequentially because TurnOutcome relies on LastResponseCache
  //   and runs last in the chain.
  // - Other events (SessionStart, PreToolUse, PostToolUse) have 1-2 sync hooks; sequential
  //   preserves deterministic evaluation order (e.g. security hook before observation).
  let results: HookRunResult[] = [];
  if (event === 'PreInvocation') {
    results = await Promise.all(
      syncHooks.map((spec) => {
        const payload = toClaudePayload(event, input, spec.claudeEvent);
        return runSyncHook(spec, JSON.stringify(payload), pluginRoot, childEnv);
      }),
    );
  } else {
    for (const spec of syncHooks) {
      const payload = toClaudePayload(event, input, spec.claudeEvent);
      const res = await runSyncHook(spec, JSON.stringify(payload), pluginRoot, childEnv);
      results.push(res);
      // Short-circuit PreToolUse on security denial
      if (event === 'PreToolUse' && res.exitCode === 2) {
        break;
      }
    }
  }

  return mapHookOutputToAgy(event, results);
}

function resolveEventName(cliArg: string | undefined, input: AgyHookInput): AgyEventName | null {
  const candidate = cliArg || (typeof input.hookEventName === 'string' ? input.hookEventName : undefined);
  if (candidate && VALID_EVENTS.has(candidate as AgyEventName)) {
    return candidate as AgyEventName;
  }
  return null;
}

async function main(): Promise<void> {
  const cliEvent = process.argv[2];
  let resolvedEvent: AgyEventName | undefined =
    cliEvent && VALID_EVENTS.has(cliEvent as AgyEventName) ? (cliEvent as AgyEventName) : undefined;

  try {
    const rawStdin = await readStdinSafe();
    let input: AgyHookInput = {};
    if (rawStdin.trim()) {
      try {
        const parsed = JSON.parse(rawStdin);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          input = parsed as AgyHookInput;
        }
      } catch (err) {
        console.error(`[agy-bridge] Invalid JSON on stdin (fail-open): ${err}`);
      }
    }

    const event = resolveEventName(cliEvent, input);
    if (!event) {
      console.error(`[agy-bridge] Unknown or missing hook event: ${String(cliEvent ?? input.hookEventName ?? '')}`);
      process.stdout.write(JSON.stringify({}) + '\n');
      process.exit(0);
    }
    resolvedEvent = event;

    const output = await handleEvent(event, input);
    process.stdout.write(JSON.stringify(output) + '\n');
    process.exit(0);
  } catch (err) {
    console.error(`[agy-bridge] Unhandled bridge error (fail-open): ${err}`);
    process.stdout.write(JSON.stringify(failOpenOutput(resolvedEvent)) + '\n');
    process.exit(0);
  }
}

if (import.meta.main) {
  void main();
}
