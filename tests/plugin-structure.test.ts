import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { join, resolve } from "path";

const ROOT = resolve(import.meta.dir, "..");
const PLUGIN = join(ROOT, "plugin");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const ATTRIBUTION_NAME = /Daniel Miessler/;
const ATTRIBUTION_URL = "https://github.com/danielmiessler/LifeOS";

const PLUGIN_KEYS = new Set([
  "$schema", "name", "displayName", "version", "description", "logo", "suggestedPrompts",
  "author", "homepage", "repository", "license", "keywords",
]);
const AGENT_KEYS = new Set([
  "name", "description", "tools", "mainAgent", "subagent", "model",
  "commandExecutionPolicy", "mcpServers", "skills", "plugins",
]);
const AGY_TOOLS = new Set([
  "read_file", "edit_file", "write_file", "run_command", "search_web",
  "invoke_subagent", "send_message", "ask_question",
]);
const MODELS = new Set(["inherit", "flash", "pro"]);
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function frontmatter(text: string): Record<string, unknown> | null {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!m) return null;
  const parsed = Bun.YAML.parse(m[1]);
  return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
}

describe("plugin/plugin.json", () => {
  const manifest = JSON.parse(read("plugin/plugin.json"));

  test("uses only allowed AGY schema keys", () => {
    const unknown = Object.keys(manifest).filter((k) => !PLUGIN_KEYS.has(k));
    expect(unknown).toEqual([]);
    expect(manifest.$schema).toBe("https://antigravity.google/schemas/v1/plugin.json");
  });

  test("core identity fields", () => {
    expect(manifest.name).toBe("lifeos");
    expect(manifest.version).toBe("8.761.0");
    expect(manifest.license).toBe("MIT");
    expect(typeof manifest.description).toBe("string");
  });

  test("at most 3 suggested prompts", () => {
    expect(Array.isArray(manifest.suggestedPrompts)).toBe(true);
    expect(manifest.suggestedPrompts.length).toBeLessThanOrEqual(3);
  });

  test("logo file exists and is a square SVG", () => {
    const logo = join(PLUGIN, manifest.logo);
    expect(existsSync(logo)).toBe(true);
    expect(readFileSync(logo, "utf8")).toContain('viewBox="0 0 128 128"');
  });

  test("author only has name/url and credits Daniel Miessler", () => {
    expect(Object.keys(manifest.author).sort()).toEqual(["name", "url"]);
    expect(manifest.author.name).toMatch(ATTRIBUTION_NAME);
    expect(manifest.author.url).toBe(ATTRIBUTION_URL);
    expect(manifest.repository).toBe(ATTRIBUTION_URL);
    expect(manifest.description).toMatch(ATTRIBUTION_NAME);
  });
});

describe("Daniel Miessler attribution", () => {
  const files = ["plugin/plugin.json", "plugin/README.md", "README.md", "CREDITS.md", "LICENSE", "plugin/LICENSE"];
  for (const f of files) {
    test(f, () => {
      expect(existsSync(join(ROOT, f))).toBe(true);
      expect(read(f)).toMatch(ATTRIBUTION_NAME);
    });
  }
  for (const f of ["plugin/plugin.json", "plugin/README.md", "README.md", "CREDITS.md"]) {
    test(`${f} links upstream repo`, () => expect(read(f)).toContain(ATTRIBUTION_URL));
  }
});

describe("plugin/rules/AGENTS.md", () => {
  const p = join(PLUGIN, "rules", "AGENTS.md");
  test("exists and is under 24000 bytes", () => {
    expect(existsSync(p)).toBe(true);
    expect(statSync(p).size).toBeLessThan(24000);
  });
  test("credits upstream and points at the constitutional layer", () => {
    const t = readFileSync(p, "utf8");
    expect(t).toMatch(ATTRIBUTION_NAME);
    expect(t).toContain(ATTRIBUTION_URL);
    expect(t).toContain("$PLUGIN_ROOT/LIFEOS/LIFEOS_SYSTEM_PROMPT.md");
    expect(t).toContain("$PLUGIN_ROOT/LIFEOS/DOCUMENTATION/ARCHITECTURE_SUMMARY.md");
    expect(t).toContain("~/.config/LIFEOS/USER/TELOS/PRINCIPAL_TELOS.md");
  });
});

describe("plugin/agents/*.md", () => {
  const dir = join(PLUGIN, "agents");
  const files = readdirSync(dir).filter((f) => f.endsWith(".md"));

  test("13 agents present", () => expect(files.length).toBe(13));

  for (const f of files) {
    describe(f, () => {
      const fm = frontmatter(readFileSync(join(dir, f), "utf8"));

      test("has YAML frontmatter with only AGY keys", () => {
        expect(fm).not.toBeNull();
        const unknown = Object.keys(fm!).filter((k) => !AGENT_KEYS.has(k));
        expect(unknown).toEqual([]);
      });

      test("kebab-case name matches filename", () => {
        expect(String(fm!.name)).toMatch(KEBAB);
        expect(`${fm!.name}.md`).toBe(f);
      });

      test("non-empty description", () => {
        expect(typeof fm!.description).toBe("string");
        expect(String(fm!.description).trim().length).toBeGreaterThan(0);
      });

      test("model is inherit|flash|pro", () => {
        if (fm!.model !== undefined) expect(MODELS.has(String(fm!.model))).toBe(true);
      });

      test("tools are valid AGY tool names", () => {
        if (fm!.tools === undefined) return;
        expect(Array.isArray(fm!.tools)).toBe(true);
        const bad = (fm!.tools as unknown[]).filter((t) => !AGY_TOOLS.has(String(t)));
        expect(bad).toEqual([]);
      });

      test("boolean flags and execution policy are well-typed", () => {
        for (const k of ["mainAgent", "subagent"]) {
          if (fm![k] !== undefined) expect(typeof fm![k]).toBe("boolean");
        }
        if (fm!.commandExecutionPolicy !== undefined) {
          expect(typeof fm!.commandExecutionPolicy).toBe("string");
        }
      });
    });
  }
});

describe("plugin/skills/*", () => {
  const dir = join(PLUGIN, "skills");
  const entries = readdirSync(dir);

  test("no stray files directly in plugin/skills/", () => {
    const stray = entries.filter((e) => !statSync(join(dir, e)).isDirectory());
    expect(stray).toEqual([]);
  });

  for (const d of entries.filter((e) => statSync(join(dir, e)).isDirectory())) {
    test(`${d}: kebab-case dir matching SKILL.md name, non-empty description`, () => {
      expect(d).toMatch(KEBAB);
      const skill = join(dir, d, "SKILL.md");
      expect(existsSync(skill)).toBe(true);
      const fm = frontmatter(readFileSync(skill, "utf8"));
      expect(fm).not.toBeNull();
      expect(fm!.name).toBe(d);
      expect(typeof fm!.description).toBe("string");
      expect(String(fm!.description).trim().length).toBeGreaterThan(0);
    });
  }
});
