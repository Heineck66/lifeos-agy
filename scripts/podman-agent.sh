#!/usr/bin/env bash
set -euo pipefail

# Runs AGY CLI (`agy`) or Claude Code (`claude`) inside an isolated Podman container
# whose ONLY host filesystem write access is this project repository at /workspace
# (or none at all in --login mode).
#
# By default, non-interactive prompt runs stream live NDJSON through the external
# `herdr-agent-monitor` project ($HERDR_MONITOR_HOME/bin/stream-render.mjs or
# `herdr-stream-render` in PATH) so Herdr panes show real-time progress and update
# status snapshots for the visual dashboard.

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMAGE="${LIFEOS_AGENT_IMAGE:-lifeos-agy-agent:latest}"
HERDR_MONITOR_HOME="${HERDR_MONITOR_HOME:-${HOME}/Work/herdr-agent-monitor}"

AGY_BIN="${AGY_BIN:-$(readlink -f "$(command -v agy 2>/dev/null || printf '%s' "${HOME}/.local/share/mise/installs/antigravity-cli/latest/antigravity")")}"
CLAUDE_BIN="${CLAUDE_BIN:-$(readlink -f "$(command -v claude 2>/dev/null || printf '%s' "${HOME}/.local/share/mise/installs/claude/latest/claude")")}"
AGY_AUTH_VOL="${LIFEOS_AGY_AUTH_VOL:-lifeos-agy-auth}"
CLAUDE_AUTH_VOL="${LIFEOS_CLAUDE_AUTH_VOL:-lifeos-claude-auth}"

CLI="agy"
MODEL=""
PROMPT=""
PROMPT_FILE=""
AGENT_NAME=""
TASK_DESC=""
STREAM=1
INTERACTIVE=0
LOGIN=0
EXTRA_ARGS=()

usage() {
  cat <<'EOF'
Usage: scripts/podman-agent.sh [options] [-- <extra-cli-args...>]

Options:
  --cli <agy|claude>        CLI binary to run inside Podman (default: agy)
  --name <agent-name>       Display name for live logs & agent-dashboard (default: <cli>-<pid>)
  --task <description>      Short task summary shown in agent-dashboard
  --login                   Run one-time interactive subscription sign-in into isolated auth volume
  --model <model>           Model identifier to pass to the CLI
  --prompt <text>           Non-interactive prompt text
  --prompt-file <path>      Read prompt text from a file (relative to repo or abs)
  --no-stream               Disable stream-json live formatting (raw CLI output)
  --interactive             Run interactively with TTY allocated (-it, disables stream-json)
  -h, --help                Show this help

Environment overrides:
  LIFEOS_AGENT_IMAGE        Podman image name (default: lifeos-agy-agent:latest)
  LIFEOS_AGY_AUTH_VOL       Podman volume for AGY auth (default: lifeos-agy-auth)
  LIFEOS_CLAUDE_AUTH_VOL    Podman volume for Claude auth (default: lifeos-claude-auth)
  CLAUDE_CODE_OAUTH_TOKEN   Optional OAuth token passthrough for Claude
  GEMINI_API_KEY            Optional API key passthrough for AGY (only if set)
  ANTHROPIC_API_KEY         Optional API key passthrough for Claude (only if set)
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --cli) CLI="${2:-}"; shift 2 ;;
    --name) AGENT_NAME="${2:-}"; shift 2 ;;
    --task) TASK_DESC="${2:-}"; shift 2 ;;
    --login) LOGIN=1; shift ;;
    --model) MODEL="${2:-}"; shift 2 ;;
    --prompt) PROMPT="${2:-}"; shift 2 ;;
    --prompt-file) PROMPT_FILE="${2:-}"; shift 2 ;;
    --no-stream) STREAM=0; shift ;;
    --interactive) INTERACTIVE=1; STREAM=0; shift ;;
    -h|--help) usage; exit 0 ;;
    --) shift; EXTRA_ARGS=("$@"); break ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [ -n "$PROMPT_FILE" ]; then
  if [ ! -f "$PROMPT_FILE" ]; then
    echo "Prompt file not found: $PROMPT_FILE" >&2
    exit 2
  fi
  PROMPT="$(cat "$PROMPT_FILE")"
fi

COMMON_PODMAN_ARGS=(
  run --rm
  --userns=keep-id
  --cap-drop=ALL
  --security-opt=no-new-privileges
  --tmpfs /tmp:rw,size=512m
)

if [ "$LOGIN" -eq 1 ]; then
  case "$CLI" in
    agy)
      [ -x "$AGY_BIN" ] || { echo "AGY binary not found at $AGY_BIN" >&2; exit 1; }
      exec podman "${COMMON_PODMAN_ARGS[@]}" -it \
        --workdir /home/agent \
        -e SSH_CONNECTION="127.0.0.1 1 127.0.0.1 22" \
        -v "${AGY_BIN}:/usr/local/bin/agy:ro" \
        -v "${AGY_AUTH_VOL}:/home/agent/.gemini/antigravity-cli" \
        "$IMAGE" /usr/local/bin/agy
      ;;
    claude)
      [ -x "$CLAUDE_BIN" ] || { echo "Claude binary not found at $CLAUDE_BIN" >&2; exit 1; }
      exec podman "${COMMON_PODMAN_ARGS[@]}" -it \
        --workdir /home/agent \
        -e CLAUDE_CONFIG_DIR="/home/agent/.claude" \
        -v "${CLAUDE_BIN}:/usr/local/bin/claude:ro" \
        -v "${CLAUDE_AUTH_VOL}:/home/agent/.claude" \
        "$IMAGE" bash -lc '
          /usr/local/bin/claude auth login --claudeai
          rc=$?
          if [ -f /home/agent/.claude.json ] && [ ! -f /home/agent/.claude/.claude.json ]; then
            cp /home/agent/.claude.json /home/agent/.claude/.claude.json
          fi
          exit $rc
        '
      ;;
    *)
      echo "Unsupported --cli '$CLI' (expected agy or claude)" >&2
      exit 2
      ;;
  esac
fi

if [ -z "$PROMPT" ] && [ "$INTERACTIVE" -eq 0 ]; then
  STREAM=0
fi

for arg in "${EXTRA_ARGS[@]}"; do
  if [ "$arg" = "--output-format" ]; then
    STREAM=0
    break
  fi
done

STREAM_RENDERER=""
if [ "$STREAM" -eq 1 ]; then
  if [ -f "${HERDR_MONITOR_HOME}/bin/stream-render.mjs" ] && command -v node >/dev/null 2>&1; then
    STREAM_RENDERER="${HERDR_MONITOR_HOME}/bin/stream-render.mjs"
  elif command -v herdr-stream-render >/dev/null 2>&1; then
    STREAM_RENDERER="$(command -v herdr-stream-render)"
  else
    STREAM=0
  fi
fi

PODMAN_ARGS=(
  "${COMMON_PODMAN_ARGS[@]}"
  --workdir /workspace
  -v "${REPO_ROOT}:/workspace:Z"
)

if [ "$INTERACTIVE" -eq 1 ]; then
  PODMAN_ARGS+=(-it)
fi

case "$CLI" in
  agy)
    [ -x "$AGY_BIN" ] || { echo "AGY binary not found at $AGY_BIN" >&2; exit 1; }
    PODMAN_ARGS+=(
      -v "${AGY_BIN}:/usr/local/bin/agy:ro"
      -v "${AGY_AUTH_VOL}:/mnt/auth:ro"
    )
    if [ -n "${GEMINI_API_KEY:-}" ]; then
      PODMAN_ARGS+=(-e "GEMINI_API_KEY")
    fi
    CLI_ARGS=(/usr/local/bin/agy --dangerously-skip-permissions)
    [ -n "$MODEL" ] && CLI_ARGS+=(--model "$MODEL")
    [ "$STREAM" -eq 1 ] && CLI_ARGS+=(--output-format stream-json)
    [ -n "$PROMPT" ] && CLI_ARGS+=(-p "$PROMPT")
    [ ${#EXTRA_ARGS[@]} -gt 0 ] && CLI_ARGS+=("${EXTRA_ARGS[@]}")
    CONTAINER_CMD=(
      podman "${PODMAN_ARGS[@]}" "$IMAGE" bash -lc '
        mkdir -p /home/agent/.gemini/antigravity-cli
        if [ -d /mnt/auth ] && [ -n "$(ls -A /mnt/auth 2>/dev/null)" ]; then
          cp -a /mnt/auth/. /home/agent/.gemini/antigravity-cli/
        fi
        exec "$@"
      ' -- "${CLI_ARGS[@]}"
    )
    ;;
  claude)
    [ -x "$CLAUDE_BIN" ] || { echo "Claude binary not found at $CLAUDE_BIN" >&2; exit 1; }
    PODMAN_ARGS+=(
      -e CLAUDE_CONFIG_DIR="/home/agent/.claude"
      -v "${CLAUDE_BIN}:/usr/local/bin/claude:ro"
      -v "${CLAUDE_AUTH_VOL}:/mnt/auth:ro"
    )
    if [ -n "${CLAUDE_CODE_OAUTH_TOKEN:-}" ]; then
      PODMAN_ARGS+=(-e "CLAUDE_CODE_OAUTH_TOKEN")
    fi
    if [ -n "${ANTHROPIC_API_KEY:-}" ]; then
      PODMAN_ARGS+=(-e "ANTHROPIC_API_KEY")
    fi
    CLI_ARGS=(/usr/local/bin/claude --dangerously-skip-permissions)
    [ -n "$MODEL" ] && CLI_ARGS+=(--model "$MODEL")
    [ "$STREAM" -eq 1 ] && CLI_ARGS+=(--output-format stream-json --verbose)
    [ -n "$PROMPT" ] && CLI_ARGS+=(-p "$PROMPT")
    [ ${#EXTRA_ARGS[@]} -gt 0 ] && CLI_ARGS+=("${EXTRA_ARGS[@]}")
    CONTAINER_CMD=(
      podman "${PODMAN_ARGS[@]}" "$IMAGE" bash -lc '
        mkdir -p /home/agent/.claude
        if [ -d /mnt/auth ] && [ -n "$(ls -A /mnt/auth 2>/dev/null)" ]; then
          cp -a /mnt/auth/. /home/agent/.claude/
          if [ -f /mnt/auth/.claude.json ] && [ ! -f /home/agent/.claude.json ]; then
            cp -a /mnt/auth/.claude.json /home/agent/.claude.json
          fi
        fi
        exec "$@"
      ' -- "${CLI_ARGS[@]}"
    )
    ;;
  *)
    echo "Unsupported --cli '$CLI' (expected agy or claude)" >&2
    exit 2
    ;;
esac

if [ "$STREAM" -eq 1 ] && [ -n "$STREAM_RENDERER" ]; then
  AGENT_NAME="${AGENT_NAME:-${CLI}-$$}"
  SAFE_NAME="$(printf '%s' "$AGENT_NAME" | tr -c 'a-zA-Z0-9._-' '-')"
  STATUS_DIR="${HERDR_MONITOR_DIR:-${REPO_ROOT}/.tmp/agent-status}"
  STATUS_FILE="${STATUS_DIR}/lifeos-agy-${SAFE_NAME}.json"
  set +e
  "${CONTAINER_CMD[@]}" | "$STREAM_RENDERER" \
    --project lifeos-agy \
    --name "$AGENT_NAME" \
    --cli "$CLI" \
    --model "$MODEL" \
    --task "$TASK_DESC" \
    --pane "${HERDR_PANE_ID:-}" \
    --status-dir "$STATUS_DIR"
  rc=${PIPESTATUS[0]}
  set -e
  "$STREAM_RENDERER" --finalize "$STATUS_FILE" --exit-code "$rc" || true
  exit "$rc"
else
  exec "${CONTAINER_CMD[@]}"
fi
