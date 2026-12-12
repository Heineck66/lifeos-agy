import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import {
  buildChildEnv,
  extractContextFromStdout,
  failOpenOutput,
  mapHookOutputToAgy,
  selectHooksForEvent,
  shouldSkipTurnDedup,
  toClaudePayload,
  translateToolCall,
  type AgyEventName,
} from '../plugin/hooks/agy-bridge';
import {
  claudeDirFor,
  envPathFor,
  lifeosConfigDirFor,
  lifeosDirFor,
  userDirFor,
} from '../plugin/LIFEOS/TOOLS/Paths';

const REPO_ROOT = resolve(import.meta.dir, '..');
const PLUGIN_ROOT = join(REPO_ROOT, 'plugin');
const PLUGIN_MEMORY_DIR = join(PLUGIN_ROOT, 'LIFEOS', 'MEMORY');

let tempRoot: string;
let tempConfigDir: string;
let tempTurnDir: string;
let memoryExistedBefore = false;

beforeAll(() => {
  memoryExistedBefore = existsSync(PLUGIN_MEMORY_DIR);
  tempRoot = mkdtempSync(join(tmpdir(), 'lifeos-agy-bridge-test-'));
  tempConfigDir = join(tempRoot, 'config-lifeos');
  tempTurnDir = join(tempRoot, 'turn-markers');
});

afterAll(() => {
  try {
    rmSync(tempRoot, { recursive: true, force: true });
  } catch {
    // best-effort cleanup
  }
  if (!memoryExistedBefore && existsSync(PLUGIN_MEMORY_DIR)) {
    try {
      rmSync(PLUGIN_MEMORY_DIR, { recursive: true, force: true });
    } catch {
      // best-effort cleanup
    }
  }
});

async function runBridgeSubprocess(
  eventArg: string | null,
  stdinPayload: unknown,
  extraEnv: Record<string, string | undefined> = {},
): Promise<{ exitCode: number; stdout: string; stderr: string; json: Record<string, unknown> }> {
  const args = ['bun', './hooks/agy-bridge.ts'];
  if (eventArg !== null) args.push(eventArg);

  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) env[k] = v;
  }
  // Ensure tests never leak host texting-guard vars unless explicitly passed
  delete env.LIFEOS_TEXTING_SESSION;
  delete env.LIFEOS_TEXTING_STATE;
  delete env.KITTY_LISTEN_ON;
  delete env.KITTY_WINDOW_ID;

  env.LIFEOS_AGY_DISABLE_ASYNC = '1';
  env.LIFEOS_CONFIG_DIR = tempConfigDir;
  env.LIFEOS_AGY_TURN_DIR = tempTurnDir;
  for (const [k, v] of Object.entries(extraEnv)) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }

  const rawStdin = typeof stdinPayload === 'string' ? stdinPayload : JSON.stringify(stdinPayload);
  const proc = Bun.spawn(args, {
    cwd: PLUGIN_ROOT,
    env,
    stdin: new Blob([rawStdin]),
    stdout: 'pipe',
    stderr: 'pipe',
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  const json = JSON.parse(stdout.trim()) as Record<string, unknown>;
  return { exitCode, stdout, stderr, json };
}

describe('Paths.ts AGY plugin resolution', () => {
  const fakeHome = '/home/tester';

  test('claudeDirFor prioritizes AGY_PLUGIN_ROOT > PLUGIN_ROOT > CLAUDE_PLUGIN_ROOT', () => {
    expect(
      claudeDirFor(
        {
          AGY_PLUGIN_ROOT: '/agy/root',
          PLUGIN_ROOT: '/plugin/root',
          CLAUDE_PLUGIN_ROOT: '/claude/root',
        },
        fakeHome,
      ),
    ).toBe('/agy/root');

    expect(
      claudeDirFor(
        {
          PLUGIN_ROOT: '/plugin/root',
          CLAUDE_PLUGIN_ROOT: '/claude/root',
        },
        fakeHome,
      ),
    ).toBe('/plugin/root');

    expect(
      claudeDirFor(
        {
          CLAUDE_PLUGIN_ROOT: '~/claude-plugin',
        },
        fakeHome,
      ),
    ).toBe('/home/tester/claude-plugin');
  });

  test('lifeosDirFor resolves <pluginRoot>/LIFEOS even when LIFEOS_DIR is also set', () => {
    expect(
      lifeosDirFor(
        {
          AGY_PLUGIN_ROOT: '/opt/agy/plugins/lifeos',
          LIFEOS_DIR: '/opt/agy/plugins/lifeos',
        },
        fakeHome,
      ),
    ).toBe('/opt/agy/plugins/lifeos/LIFEOS');

    expect(
      lifeosDirFor(
        {
          PLUGIN_ROOT: '/opt/plugins/lifeos',
        },
        fakeHome,
      ),
    ).toBe('/opt/plugins/lifeos/LIFEOS');
  });

  test('falls back to ~/.claude and ~/.claude/LIFEOS when plugin env vars are absent', () => {
    expect(claudeDirFor({}, fakeHome)).toBe('/home/tester/.claude');
    expect(lifeosDirFor({}, fakeHome)).toBe('/home/tester/.claude/LIFEOS');
  });

  test('lifeosConfigDirFor honors LIFEOS_CONFIG_DIR and defaults to ~/.config/LIFEOS', () => {
    expect(lifeosConfigDirFor({}, fakeHome)).toBe('/home/tester/.config/LIFEOS');
    expect(lifeosConfigDirFor({ LIFEOS_CONFIG_DIR: '~/custom/lifeos' }, fakeHome)).toBe(
      '/home/tester/custom/lifeos',
    );
  });

  test('userDirFor and envPathFor resolve USER and .env under LIFEOS_CONFIG_DIR for AGY', () => {
    expect(userDirFor({ AGY_PLUGIN_ROOT: '/opt/agy/plugins/lifeos' }, fakeHome)).toBe(
      '/home/tester/.config/LIFEOS/USER',
    );
    expect(envPathFor({ AGY_PLUGIN_ROOT: '/opt/agy/plugins/lifeos' }, fakeHome)).toBe(
      '/home/tester/.config/LIFEOS/.env',
    );

    expect(
      userDirFor(
        { AGY_PLUGIN_ROOT: '/opt/agy/plugins/lifeos', LIFEOS_CONFIG_DIR: '~/custom-lifeos' },
        fakeHome,
      ),
    ).toBe('/home/tester/custom-lifeos/USER');
    expect(
      envPathFor(
        { AGY_PLUGIN_ROOT: '/opt/agy/plugins/lifeos', LIFEOS_CONFIG_DIR: '~/custom-lifeos' },
        fakeHome,
      ),
    ).toBe('/home/tester/custom-lifeos/.env');

    expect(
      userDirFor(
        { CLAUDE_CONFIG_DIR: '/tmp/isolated-claude', LIFEOS_CONFIG_DIR: '/tmp/ignored' },
        fakeHome,
      ),
    ).toBe('/tmp/isolated-claude/LIFEOS/USER');
    expect(
      envPathFor(
        { CLAUDE_CONFIG_DIR: '/tmp/isolated-claude', LIFEOS_CONFIG_DIR: '/tmp/ignored' },
        fakeHome,
      ),
    ).toBe('/tmp/isolated-claude/.env');

    expect(userDirFor({}, fakeHome)).toBe('/home/tester/.claude/LIFEOS/USER');
    expect(envPathFor({}, fakeHome)).toBe('/home/tester/.claude/.env');
  });
});

describe('plugin/hooks.json AGY schema', () => {
  const hooksJson = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'hooks.json'), 'utf-8')) as Record<
    string,
    Record<string, unknown[]>
  >;

  test('SessionStart, PreInvocation, Stop use flat handler arrays with relative commands', () => {
    const flatEvents: Array<[string, AgyEventName]> = [
      ['lifeos-session-start', 'SessionStart'],
      ['lifeos-pre-invocation', 'PreInvocation'],
      ['lifeos-stop', 'Stop'],
    ];

    for (const [hookKey, eventName] of flatEvents) {
      const entries = hooksJson[hookKey]?.[eventName] as Array<Record<string, unknown>>;
      expect(Array.isArray(entries)).toBe(true);
      expect(entries.length).toBeGreaterThan(0);
      for (const entry of entries) {
        expect(entry.type).toBe('command');
        expect(typeof entry.command).toBe('string');
        expect(entry.command).toBe(`bun ./hooks/agy-bridge.ts ${eventName}`);
        expect(String(entry.command)).not.toContain('${PLUGIN_ROOT}');
        expect(typeof entry.timeout).toBe('number');
        expect(entry.hooks).toBeUndefined();
      }
    }
  });

  test('PreToolUse and PostToolUse use grouped matcher arrays with relative commands', () => {
    const groupedEvents: Array<[string, AgyEventName]> = [
      ['lifeos-pre-tool', 'PreToolUse'],
      ['lifeos-post-tool', 'PostToolUse'],
    ];

    for (const [hookKey, eventName] of groupedEvents) {
      const groups = hooksJson[hookKey]?.[eventName] as Array<{
        matcher: string;
        hooks: Array<Record<string, unknown>>;
      }>;
      expect(Array.isArray(groups)).toBe(true);
      expect(groups.length).toBeGreaterThan(0);
      for (const group of groups) {
        expect(typeof group.matcher).toBe('string');
        expect(group.matcher.length).toBeGreaterThan(0);
        expect(Array.isArray(group.hooks)).toBe(true);
        for (const h of group.hooks) {
          expect(h.type).toBe('command');
          expect(h.command).toBe(`bun ./hooks/agy-bridge.ts ${eventName}`);
          expect(String(h.command)).not.toContain('${PLUGIN_ROOT}');
          expect(typeof h.timeout).toBe('number');
        }
      }
    }
  });
});

describe('agy-bridge pure helpers', () => {
  test('buildChildEnv populates AGY/plugin env vars cleanly', () => {
    const env = buildChildEnv({}, '/my/plugin', '/home/alice');
    expect(env.PLUGIN_ROOT).toBe('/my/plugin');
    expect(env.AGY_PLUGIN_ROOT).toBe('/my/plugin');
    expect(env.CLAUDE_PLUGIN_ROOT).toBe('/my/plugin');
    expect(env.LIFEOS_DIR).toBe('/my/plugin/LIFEOS');
    expect(env.LIFEOS_CONFIG_DIR).toBe('/home/alice/.config/LIFEOS');
    expect(env.LIFEOS_HARNESS).toBe('agy');
  });

  test('translateToolCall maps all 6 AGY tools to Claude Code equivalents', () => {
    expect(
      translateToolCall({ name: 'run_command', args: { CommandLine: 'ls -la' } }),
    ).toMatchObject({
      tool_name: 'Bash',
      tool_input: { command: 'ls -la' },
    });

    expect(
      translateToolCall({ name: 'read_file', args: { Path: '/tmp/a.txt', StartLine: 10, EndLine: 20 } }),
    ).toMatchObject({
      tool_name: 'Read',
      tool_input: { file_path: '/tmp/a.txt', offset: 10, limit: 20 },
    });

    expect(
      translateToolCall({
        name: 'edit_file',
        args: { Path: '/tmp/a.txt', Target: 'old', Replacement: 'new' },
      }),
    ).toMatchObject({
      tool_name: 'Edit',
      tool_input: { file_path: '/tmp/a.txt', old_string: 'old', new_string: 'new' },
    });

    expect(
      translateToolCall({
        name: 'write_file',
        args: { Path: '/tmp/b.txt', Content: 'hello world' },
      }),
    ).toMatchObject({
      tool_name: 'Write',
      tool_input: { file_path: '/tmp/b.txt', content: 'hello world' },
    });

    expect(
      translateToolCall({
        name: 'invoke_subagent',
        args: { TypeName: 'research', Role: 'Code Explorer', Prompt: 'find bugs', Model: 'pro' },
      }),
    ).toMatchObject({
      tool_name: 'Agent',
      tool_input: {
        subagent_type: 'research',
        description: 'Code Explorer',
        prompt: 'find bugs',
        model: 'pro',
      },
    });

    expect(
      translateToolCall({
        name: 'ask_question',
        args: { questions: [{ question: 'Proceed?' }] },
      }),
    ).toMatchObject({
      tool_name: 'AskUserQuestion',
      tool_input: { questions: [{ question: 'Proceed?' }] },
    });

    expect(
      translateToolCall({ name: 'custom_tool', args: { foo: 'bar' } }),
    ).toEqual({
      tool_name: 'custom_tool',
      tool_input: { foo: 'bar' },
    });
  });

  test('toClaudePayload translates camelCase AGY payloads to snake_case Claude payloads', () => {
    const preInv = toClaudePayload('PreInvocation', {
      conversationId: 'conv-123',
      transcriptPath: '/tmp/transcript.jsonl',
      cwd: '/workspace',
      modelName: 'gemini-pro',
      lastUserInput: 'Fix the hook bridge',
    });
    expect(preInv).toEqual({
      session_id: 'conv-123',
      transcript_path: '/tmp/transcript.jsonl',
      cwd: '/workspace',
      hook_event_name: 'UserPromptSubmit',
      model: 'gemini-pro',
      prompt: 'Fix the hook bridge',
    });

    const postErr = toClaudePayload(
      'PostToolUse',
      {
        conversationId: 'conv-123',
        workspacePaths: ['/workspace'],
        toolCall: { id: 'tc-9', name: 'run_command', args: { CommandLine: 'false' } },
        error: 'exit code 1',
      },
      'PostToolUseFailure',
    );
    expect(postErr).toMatchObject({
      session_id: 'conv-123',
      cwd: '/workspace',
      hook_event_name: 'PostToolUseFailure',
      tool_name: 'Bash',
      tool_input: { command: 'false' },
      tool_use_id: 'tc-9',
      error: 'exit code 1',
      tool_response: { error: 'exit code 1' },
    });

    const stopPayload = toClaudePayload('Stop', {
      conversationId: 'conv-123',
      continuationActive: true,
      terminationReason: 'end_turn',
    });
    expect(stopPayload).toMatchObject({
      session_id: 'conv-123',
      hook_event_name: 'Stop',
      stop_hook_active: true,
      termination_reason: 'end_turn',
    });
  });

  test('extractContextFromStdout handles JSON and plain text shapes', () => {
    expect(
      extractContextFromStdout(
        JSON.stringify({
          hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: 'Reminder A' },
        }),
      ),
    ).toBe('Reminder A');

    expect(extractContextFromStdout(JSON.stringify({ additionalContext: 'Reminder B' }))).toBe(
      'Reminder B',
    );

    expect(extractContextFromStdout(JSON.stringify({ systemMessage: 'System C' }))).toBe('System C');

    expect(
      extractContextFromStdout(
        JSON.stringify({ hookSpecificOutput: { sessionTitle: 'Ignored Title' } }),
      ),
    ).toBeNull();

    expect(extractContextFromStdout('<time-now>\n12:00 UTC\n</time-now>\n')).toBe(
      '<time-now>\n12:00 UTC\n</time-now>',
    );
  });

  test('mapHookOutputToAgy maps SessionStart, PreInvocation, PreToolUse, PostToolUse, and Stop', () => {
    // SessionStart / PreInvocation aggregation
    expect(
      mapHookOutputToAgy('PreInvocation', [
        { hook: 'TimeContext', exitCode: 0, stdout: '<time-now>12:00</time-now>', stderr: '' },
        {
          hook: 'DriftReminder',
          exitCode: 0,
          stdout: JSON.stringify({ hookSpecificOutput: { additionalContext: 'Keep concise' } }),
          stderr: '',
        },
      ]),
    ).toEqual({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: '<time-now>12:00</time-now>\n\nKeep concise',
          },
        },
      ],
    });

    expect(mapHookOutputToAgy('SessionStart', [])).toEqual({});

    // PreToolUse allow & deny variants
    expect(
      mapHookOutputToAgy('PreToolUse', [
        { hook: 'AgentInvocation', exitCode: 0, stdout: '', stderr: '' },
      ]),
    ).toEqual({ decision: 'allow' });

    expect(
      mapHookOutputToAgy('PreToolUse', [
        { hook: 'TextingGuard', exitCode: 2, stdout: '', stderr: '[TEXTING-GUARD] blocked' },
      ]),
    ).toEqual({ decision: 'deny', reason: '[TEXTING-GUARD] blocked' });

    expect(
      mapHookOutputToAgy('PreToolUse', [
        {
          hook: 'CustomGuard',
          exitCode: 0,
          stdout: JSON.stringify({ decision: 'block', reason: 'Forbidden command' }),
          stderr: '',
        },
      ]),
    ).toEqual({ decision: 'deny', reason: 'Forbidden command' });

    expect(
      mapHookOutputToAgy('PreToolUse', [
        {
          hook: 'PermGuard',
          exitCode: 0,
          stdout: JSON.stringify({
            hookSpecificOutput: {
              permissionDecision: 'deny',
              permissionDecisionReason: 'Protected path',
            },
          }),
          stderr: '',
        },
      ]),
    ).toEqual({ decision: 'deny', reason: 'Protected path' });

    // PostToolUse always returns {}
    expect(
      mapHookOutputToAgy('PostToolUse', [
        { hook: 'PostToolObserver', exitCode: 0, stdout: '{"additionalContext":"x"}', stderr: '' },
      ]),
    ).toEqual({});

    // Stop allow vs continue
    expect(
      mapHookOutputToAgy('Stop', [{ hook: 'StopGates', exitCode: 0, stdout: '', stderr: '' }]),
    ).toEqual({});

    expect(
      mapHookOutputToAgy('Stop', [
        {
          hook: 'StopGates',
          exitCode: 0,
          stdout: JSON.stringify({ decision: 'block', reason: 'Missing verification evidence' }),
          stderr: '',
        },
      ]),
    ).toEqual({ decision: 'continue', reason: 'Missing verification evidence' });
  });

  test('shouldSkipTurnDedup deduplicates repeat invocations for the same prompt', () => {
    const dir = join(tempTurnDir, 'unit-dedup');
    expect(shouldSkipTurnDedup('conv-A', 'Prompt 1', dir)).toBe(false);
    expect(shouldSkipTurnDedup('conv-A', 'Prompt 1', dir)).toBe(true);
    expect(shouldSkipTurnDedup('conv-A', 'Prompt 1', dir)).toBe(true);
    // New prompt in same conversation triggers hooks again
    expect(shouldSkipTurnDedup('conv-A', 'Prompt 2', dir)).toBe(false);
    expect(shouldSkipTurnDedup('conv-A', 'Prompt 2', dir)).toBe(true);
    // Different conversation with same prompt text is independent
    expect(shouldSkipTurnDedup('conv-B', 'Prompt 2', dir)).toBe(false);
  });

  test('selectHooksForEvent excludes Claude-settings-mutating hooks and forwards PostToolUseFailure', () => {
    const startHooks = selectHooksForEvent('SessionStart', {});
    const startPaths = startHooks.map((h) => h.relPath);
    expect(startPaths).toContain('hooks/LoadContext.hook.ts');
    expect(startPaths).not.toContain('hooks/HookHealer.hook.ts');
    expect(startPaths).not.toContain('LIFEOS/TOOLS/SettingsBackport.ts');
    expect(startPaths).not.toContain('LIFEOS/TOOLS/MergeSettings.ts');
    expect(startPaths).not.toContain('hooks/KittyEnvPersist.hook.ts');

    const failHooks = selectHooksForEvent('PostToolUse', {
      toolCall: { name: 'run_command', args: { CommandLine: 'bad' } },
      error: 'command failed',
    });
    expect(failHooks.every((h) => h.claudeEvent === 'PostToolUseFailure')).toBe(true);
  });

  test('failOpenOutput returns allow for PreToolUse and empty object otherwise', () => {
    expect(failOpenOutput('PreToolUse')).toEqual({ decision: 'allow' });
    expect(failOpenOutput('SessionStart')).toEqual({});
    expect(failOpenOutput('Stop')).toEqual({});
  });
});

describe('agy-bridge end-to-end subprocess tests', () => {
  test('SessionStart executes LoadContext and emits valid AGY JSON', async () => {
    const res = await runBridgeSubprocess('SessionStart', {
      conversationId: 'e2e-session-start',
      workspacePaths: [REPO_ROOT],
      cwd: REPO_ROOT,
      hookEventName: 'SessionStart',
    });

    expect(res.exitCode).toBe(0);
    // LoadContext emits dynamic context or ready banner -> wrapped in injectSteps
    expect(Array.isArray(res.json.injectSteps)).toBe(true);
    const steps = res.json.injectSteps as Array<{ systemMessage: { systemMessage: string } }>;
    expect(steps.length).toBe(1);
    expect(steps[0].systemMessage.systemMessage).toContain('LifeOS');
  });

  test('PreInvocation injects context on first call and deduplicates repeat invocations in the same turn', async () => {
    const payload = {
      conversationId: 'e2e-pre-inv-conv',
      workspacePaths: [REPO_ROOT],
      cwd: REPO_ROOT,
      modelName: 'gemini-pro',
      lastUserInput: 'Summarize current status',
      invocationNum: 1,
      initialNumSteps: 0,
      hookEventName: 'PreInvocation',
    };

    // First model call for this user prompt runs UserPromptSubmit hooks (e.g. TimeContext)
    const first = await runBridgeSubprocess('PreInvocation', payload);
    expect(first.exitCode).toBe(0);
    expect(Array.isArray(first.json.injectSteps)).toBe(true);
    const firstMsg = (first.json.injectSteps as Array<{ systemMessage: { systemMessage: string } }>)[0]
      .systemMessage.systemMessage;
    expect(firstMsg).toContain('<time-now>');

    // Second model call within the same tool loop (same lastUserInput) is deduplicated -> {}
    const second = await runBridgeSubprocess('PreInvocation', {
      ...payload,
      invocationNum: 2,
      initialNumSteps: 3,
    });
    expect(second.exitCode).toBe(0);
    expect(second.json).toEqual({});

    // Next user turn (changed lastUserInput) runs hooks again
    const third = await runBridgeSubprocess('PreInvocation', {
      ...payload,
      lastUserInput: 'Now run the tests',
      invocationNum: 3,
    });
    expect(third.exitCode).toBe(0);
    expect(Array.isArray(third.json.injectSteps)).toBe(true);
  });

  test('PreToolUse allows normal tools and denies when security guard exits 2', async () => {
    const allowRes = await runBridgeSubprocess('PreToolUse', {
      conversationId: 'e2e-pre-tool',
      cwd: REPO_ROOT,
      toolCall: {
        id: 'call-1',
        name: 'run_command',
        args: { CommandLine: 'echo hello' },
      },
      stepIdx: 1,
      hookEventName: 'PreToolUse',
    });
    expect(allowRes.exitCode).toBe(0);
    expect(allowRes.json).toEqual({ decision: 'allow' });

    const subagentAllow = await runBridgeSubprocess('PreToolUse', {
      conversationId: 'e2e-pre-tool',
      cwd: REPO_ROOT,
      toolCall: {
        id: 'call-2',
        name: 'invoke_subagent',
        args: { TypeName: 'research', Role: 'Explorer', Prompt: 'Inspect docs' },
      },
      stepIdx: 2,
      hookEventName: 'PreToolUse',
    });
    expect(subagentAllow.exitCode).toBe(0);
    expect(subagentAllow.json).toEqual({ decision: 'allow' });

    // Half-armed TextingGuard (LIFEOS_TEXTING_SESSION set without LIFEOS_TEXTING_STATE) fails closed with exit 2
    const denyRes = await runBridgeSubprocess(
      'PreToolUse',
      {
        conversationId: 'e2e-pre-tool-deny',
        cwd: REPO_ROOT,
        toolCall: {
          id: 'call-3',
          name: 'run_command',
          args: { CommandLine: 'cat ~/.env' },
        },
        stepIdx: 3,
        hookEventName: 'PreToolUse',
      },
      { LIFEOS_TEXTING_SESSION: '+15550001234', LIFEOS_TEXTING_STATE: undefined },
    );
    expect(denyRes.exitCode).toBe(0);
    expect(denyRes.json.decision).toBe('deny');
    expect(String(denyRes.json.reason)).toContain('TEXTING-GUARD');
  });

  test('PostToolUse returns {} on both success and error (PostToolUseFailure forwarding)', async () => {
    const okRes = await runBridgeSubprocess('PostToolUse', {
      conversationId: 'e2e-post-tool',
      cwd: REPO_ROOT,
      toolCall: {
        id: 'call-10',
        name: 'read_file',
        args: { Path: join(REPO_ROOT, 'CREDITS.md') },
      },
      stepIdx: 1,
      hookEventName: 'PostToolUse',
    });
    expect(okRes.exitCode).toBe(0);
    expect(okRes.json).toEqual({});

    const errRes = await runBridgeSubprocess('PostToolUse', {
      conversationId: 'e2e-post-tool',
      cwd: REPO_ROOT,
      toolCall: {
        id: 'call-11',
        name: 'run_command',
        args: { CommandLine: 'exit 1' },
      },
      stepIdx: 2,
      error: 'Command exited with code 1',
      hookEventName: 'PostToolUse',
    });
    expect(errRes.exitCode).toBe(0);
    expect(errRes.json).toEqual({});
  });

  test('Stop honors continuationActive loop-breaker immediately and runs Stop hooks when false', async () => {
    const loopBreaker = await runBridgeSubprocess('Stop', {
      conversationId: 'e2e-stop-loop',
      cwd: REPO_ROOT,
      executionNum: 2,
      terminationReason: 'end_turn',
      fullyIdle: true,
      continuationActive: true,
      hookEventName: 'Stop',
    });
    expect(loopBreaker.exitCode).toBe(0);
    expect(loopBreaker.json).toEqual({});

    const normalStop = await runBridgeSubprocess('Stop', {
      conversationId: 'e2e-stop-normal',
      cwd: REPO_ROOT,
      executionNum: 1,
      terminationReason: 'end_turn',
      fullyIdle: true,
      continuationActive: false,
      hookEventName: 'Stop',
    });
    expect(normalStop.exitCode).toBe(0);
    // Either {} (allow stop) or { decision: 'continue', reason } if a gate fires
    if (normalStop.json.decision !== undefined) {
      expect(normalStop.json.decision).toBe('continue');
      expect(typeof normalStop.json.reason).toBe('string');
    } else {
      expect(normalStop.json).toEqual({});
    }
  });

  test('falls back to stdin.hookEventName when CLI arg is omitted and fails open on malformed stdin', async () => {
    const fallbackRes = await runBridgeSubprocess(null, {
      conversationId: 'e2e-fallback',
      cwd: REPO_ROOT,
      hookEventName: 'PreToolUse',
      toolCall: { id: 'call-99', name: 'read_file', args: { Path: '/tmp/foo.txt' } },
    });
    expect(fallbackRes.exitCode).toBe(0);
    expect(fallbackRes.json).toEqual({ decision: 'allow' });

    const badStdinRes = await runBridgeSubprocess('PreToolUse', '{not valid json');
    expect(badStdinRes.exitCode).toBe(0);
    expect(badStdinRes.json).toEqual({ decision: 'allow' });
  });
});

describe('AGY USER/CONFIG path resolution across tools', () => {
  const runTool = async (relScript: string, args: string[], extraEnv: Record<string, string>) => {
    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) {
      if (v !== undefined) env[k] = v;
    }
    delete env.LIFEOS_CONFIG_PATH;
    delete env.CLAUDE_CONFIG_DIR;
    delete env.LIFEOS_SKILLS_DIR;
    delete env.LIFEOS_DIR;
    env.AGY_PLUGIN_ROOT = PLUGIN_ROOT;
    Object.assign(env, extraEnv);

    const proc = Bun.spawn(['bun', join(PLUGIN_ROOT, relScript), ...args], {
      cwd: PLUGIN_ROOT,
      env,
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    return { exitCode, stdout, stderr };
  };

  test('LifeosConfig.ts resolves LIFEOS_CONFIG_DIR and accepts empty fish_reference_id', async () => {
    const cfgDir = join(tempRoot, 'cfg-lifeos-config');
    const cfgPath = join(cfgDir, 'USER', 'CONFIG', 'LIFEOS_CONFIG.toml');
    mkdirSync(join(cfgDir, 'USER', 'CONFIG'), { recursive: true });
    writeFileSync(
      cfgPath,
      [
        '[principal]',
        'name = "Tester"',
        'timezone = "UTC"',
        '[da]',
        'name = "Zero"',
        '[da.voices.main]',
        'fish_reference_id = ""',
      ].join('\n') + '\n',
      'utf8',
    );

    const res = await runTool('LIFEOS/TOOLS/LifeosConfig.ts', [], { LIFEOS_CONFIG_DIR: cfgDir });
    expect(res.exitCode).toBe(0);
    const parsed = JSON.parse(res.stdout);
    expect(parsed.principal.name).toBe('Tester');
    expect(parsed.da.name).toBe('Zero');
    expect(parsed.paths.userDir).toBe(join(cfgDir, 'USER'));
  });

  test('DetectInference.ts dry run targets <LIFEOS_CONFIG_DIR>/USER/CONFIG/inference-vendor.json', async () => {
    const cfgDir = join(tempRoot, 'cfg-detect');
    mkdirSync(join(cfgDir, 'USER', 'CONFIG'), { recursive: true });

    const res = await runTool('skills/lifeos/Tools/DetectInference.ts', [], {
      LIFEOS_CONFIG_DIR: cfgDir,
      LIFEOS_DETECT_KEYCHAIN: 'off',
    });
    expect(res.exitCode).toBe(0);
    const parsed = JSON.parse(res.stdout);
    expect(parsed.target).toBe(join(cfgDir, 'USER', 'CONFIG', 'inference-vendor.json'));
  });

  test('MemoryHealthCheck.ts passes with 0 criticals on AGY hooks.json + temp LIFEOS_CONFIG_DIR', async () => {
    const cfgDir = join(tempRoot, 'cfg-health');
    mkdirSync(join(cfgDir, 'USER', 'PRINCIPAL'), { recursive: true });
    mkdirSync(join(cfgDir, 'USER', 'DIGITAL_ASSISTANT'), { recursive: true });
    writeFileSync(
      join(cfgDir, 'USER', 'PRINCIPAL', 'PRINCIPAL_MEMORY.md'),
      '# Principal Memory\n\n<!-- BEGIN ENTRIES -->\n<!-- END ENTRIES -->\n',
      'utf8',
    );
    writeFileSync(
      join(cfgDir, 'USER', 'DIGITAL_ASSISTANT', 'DA_MEMORY.md'),
      '# DA Memory\n\n<!-- BEGIN ENTRIES -->\n<!-- END ENTRIES -->\n',
      'utf8',
    );

    const res = await runTool('LIFEOS/TOOLS/MemoryHealthCheck.ts', [], {
      LIFEOS_CONFIG_DIR: cfgDir,
      CORTEX_HEALTH_NO_WRITE: '1',
    });
    const report = JSON.parse(res.stdout);
    expect(report.counts.critical).toBe(0);
    const ids = (report.findings as Array<{ id: string }>).map((f) => f.id);
    const okIds = report.ok_summary as string[];
    expect(ids).not.toContain('settings-missing:settings.json');
    expect(okIds).toContain('principal-memory-present');
    expect(okIds).toContain('da-memory-present');
    expect(okIds).toContain('settings-hook-present:MemoryTurnStart.hook.ts');
  });

  test('InterviewScan.ts --json resolves Phase 0 targets under LIFEOS_CONFIG_DIR/USER', async () => {
    const cfgDir = join(tempRoot, 'cfg-scan');
    mkdirSync(join(cfgDir, 'USER'), { recursive: true });

    const res = await runTool('LIFEOS/TOOLS/InterviewScan.ts', ['--json'], {
      LIFEOS_CONFIG_DIR: cfgDir,
    });
    expect(res.exitCode).toBe(0);
    const report = JSON.parse(res.stdout) as { targets: Array<{ phase: number; name: string; path: string }> };
    const phase0 = report.targets.filter((t) => t.phase === 0);
    expect(phase0.length).toBeGreaterThan(0);
    for (const t of phase0) {
      if (t.name === '.env/credentials') {
        expect(t.path).toBe(join(cfgDir, '.env'));
      } else {
        expect(t.path.startsWith(join(cfgDir, 'USER') + '/')).toBe(true);
      }
    }
  });
});
