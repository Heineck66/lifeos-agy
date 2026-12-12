---
name: assay
metadata:
  short-description: "Evaluates prompts, models and agents with code asserts, calibrated judges, pass@k and A/B tests; designs judgment questions and code-extract-decide-write pipelines."
version: 2.9.3
evals:
  suites: [core-dispositions]
  deterministic:
    - command: "bun LIFEOS/ASSAY/QuestionSystem.ts validate LIFEOS/ASSAY/fixtures/question-system.example.json"
      falsifier: "the clean example question system exits nonzero"
description: "Assertion-first eval framework: code asserts, calibrated judges, pass@k, A/B comparison, agentic evals, judgment-layer question systems and code-extract-decide-write pipelines. USE WHEN eval, evaluate, benchmark, judge, judge prompt, judge panel, regression test, assert, llm-rubric, calibrate judge, judged residue, pass@k, pass^k, grade output, compare prompts or models, A/B test, which model did we like, model retro, ablation, with/without, test agent, agentic eval, noul/choice/score question, glance row, judged miss, proof this, check the output, did it come out as asked, design judgment questions, question system, design a pipeline, extract values, Clairic, LLM-only baseline, judgment layer status/report/tune, is this caller ready to enforce. NOT FOR scientific-method framing (Science), property/mutation testing (Hardening), live UI verification (Interceptor), non-eval prompts (Prompting), TypeSafe apps outside LifeOS (typesafe-ai)."
---

# Assay — Assertion-First AI Evaluation

**Contents:** Ideal State · Intent Routing · The taxonomy · Choosing a check: tier first, then shape · Selection, acceptance, and unavailable evidence · The canonical path · Doctrine (from Anthropic; encode, don't restate) · The image lane (visual evals) · Harness integration · Judgment-layer question systems · Data & Config · Gotchas · Examples

An eval gives an AI an input, then applies **assertions** to its output to measure success (Anthropic's definition). A case is `{id, prompt, assert:[...]}`. Each assertion is either deterministic (code, free) or model-graded (a calibrated judge). Cases run multiple trials and report **pass^k** (every trial passes; the reliability metric and the regression gate) and **pass@k** (any trial passes). Proof applies the same tiers to one run's output (the film, image, page, email or document it made) against what was asked, before the principal sees it: `Intents/Proof.md`, with the whole system in `LIFEOS/DOCUMENTATION/Assay/AssaySystem.md`. CreateQuestions designs the fast tier itself: it turns a fuzzy decision into a measured judgment-layer question system (`LIFEOS/DOCUMENTATION/Assay/AssaySystem.md` § Judgment layer).

Sources: [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) (2026-01), [A Statistical Approach to Model Evaluations](https://www.anthropic.com/research/statistical-approach-to-model-evals) (2024-11), [develop tests](https://platform.claude.com/docs/en/docs/build-with-claude/develop-tests), the eval-awareness contamination post (2026-03), and the live `claude plugin eval` surface.

**Freshness contract:** "aligned to Anthropic's doctrine" is a live claim. When designing a new suite class or touching `## Doctrine`, re-fetch the demystifying-evals post and flag where it has moved. Report divergence, never auto-adopt; an unreachable URL never blocks a run.

## Ideal State

- Every check sits at the lowest tier that can honestly answer it (code, glance, judge, human), and only code runs on a blocking path.
- Every score ships with pass^k, SEM and a 95% CI from the trials that completed, with the requested and completed trial counts beside it; fewer completed trials than requested never claims pass^k.
- A judged check is calibrated against the principal's labels or reads PROVISIONAL wherever it shows, and a judged suite keeps an adversarial fixture its judge must fail.
- A produced artifact is checked by Proof against what was asked before the principal sees it, and the receipt is bound to its bytes.
- Transport failures, malformed verdicts and missing observations are reported as unavailable evidence, never as a pass, a quality failure or an adversarial catch.
- A fuzzy decision handed to CreateQuestions leaves as a validated question system whose accuracy was measured on held-out cases the designer never saw, with its margin over one holistic baseline question, or as a stated finding that the judgment layer does not fit and what does; a design ends at a saved shadow registry row and never moves a caller toward enforce.
- When Assay builds the eval system for a project, the project's ISA ends current: every criterion it checks names its suite or glance question in Test Strategy, and the hand-rolled eval code, rows and stale criteria it replaced are removed in the same change.

## Intent Routing

| Intent | Trigger | File |
|----------|---------|------|
| **Proof** | "proof this", "check the output", "did it come out as asked", before showing any produced artifact | `Intents/Proof.md` |
| **RunEval** | "run the eval", "run suite", "evaluate this" | `Intents/RunEval.md` |
| **CreateSuite** | "new eval", "create a suite", "eval for X" | `Intents/CreateSuite.md` |
| **CreateJudge** | "write a judge", "llm-rubric", "grading criteria", "noul, choice or score", "glance question" | `Intents/CreateJudge.md` |
| **Calibrate** | "calibrate the judge", "judge agreement", "judged residue", "shrink the judges", "judged miss", "bunker miss" | `Intents/Calibrate.md` |
| **Compare** | "compare prompts", "compare models", "A/B this", "with/without", "ablation" | `Intents/Compare.md` |
| **ModelRetro** | "which model did we like", "model retro", "compare models looking back", "how did model X do historically" | `Intents/ModelRetro.md` |
| **RunAgentic** | "multi-turn eval", "agentic eval", "eval with tools", "plugin eval" | `Intents/RunAgentic.md` |
| **ViewResults** | "eval results", "how did it score", "saturation" | `Intents/ViewResults.md` |
| **CreateQuestions** | "design judgment questions for X", "turn this fuzzy call into a question system", "what should the engine ask about X", "question system for X", "design a pipeline for X", "extract fields from X", "cheapest way to do X vs an LLM" | `Intents/CreateQuestions.md` |
> The Bunker CLI is maintainer-private and not in the public release; run code rows with `bun test ./<path>` and suite rows with `bun skills/assay/Tools/EvalRunner.ts`.

| File | Read when |
|------|-----------|
| `References/Progressive.md` | timing, depth, skill coverage, the engine-then-judge escalation, and actual harness context |
| `References/QuestionDesign.md` | designing or reviewing any judgment-layer question system: the design doctrine every CreateQuestions designer and second opinion reads in full, and the home of the engine-behaviour facts (independent questions, negation, choice and score confidence, option names, secret-shaped state) |
| `References/VisionJudgeProviders.md` | grading images: provider selection per suite, private-image consent, capability probes, failure behavior |
| `EvalState.md` | reading this skill's own current suite scores and iteration log (machine-written by `Tools/EvalState.ts`; never hand-edited) |
| `Tools/Proof.help.md` | the `Proof.ts` commands and flags |
| `Tools/IntentRubric.help.md` | turning an intent's Ideal State and Anti-criteria into a suite rubric |
| `Tools/Tournament.help.md` | the `Tournament.ts` flags |
| `Tools/VideoEval.help.md` | evaluating a rendered video (watermark, voice, script, typography, animation): the check ids, bars, memo and `VideoEval.ts` flags |
| `Suites/` | the skill's eval suites; eval data, never edited as prose |
| `Libraries/` | the shared checks every output of a type inherits when compile builds its evals |
| `Tools/Compile.help.md` | the `Compile.ts` flags |
| `Tools/CompileEstate.help.md` | compiling every in-scope ISA (`projects,recent:14d`) before a `Compile.ts merge` pass |
| `Setup.md` | first-time setup: the judge accounts (Claude, OpenAI, Cloudflare), the optional config files, and a proof that needs no key |

## The taxonomy

`eval` is the parent word for every check a criterion carries. Its two branches are the **assert** (a tool says no: `Assertions.ts`, `bun test`, a curl probe) and the **judged** check (a model or Assay's judgment layer says no, bound to content derived from the ideal state). A judged check takes one of three harness shapes: a **glance** row (one typed question to the judgment layer over state that already exists), a **rubric** run from an `eval` suite (`Judge.ts`, one output scored against anchored levels), or a **tournament** on a `pairwise` row (`Tournament.ts`, every pair judged in both orders, then a shuffled-seed rerun). `manual` is not a class; it is the top of the ladder below, and every attestation the principal gives is a label for the rung beneath it. What makes a judge good is its content, derived from the ISA's articulated ideal state. The same words appear in ISAFormat § *Verifier classes, lanes, and stages*, TestingDoctrine, the Bunker doc, the Algorithm, and the ISA skill; change them everywhere or nowhere.

**The four-tier ladder.** Every check sits on one of four tiers, ordered by speed and by how much intelligence the verifier needs: `code`, `glance`, `judge`, `human`. Code is a tool that exits zero. The `glance` tier is one typed question to Assay's judgment layer, answered with a probability, far faster than a model judge (the sub-second figure was measured on the engine retired 2026-10-10 and not re-measured; `skills/assay/References/QuestionDesign.md`). Judge is a model reading an output against anchored levels or a flipped bracket, in seconds to minutes. Human is the principal recognizing the thing on encounter. The tier is derived from the row's `type` and is never authored: the deterministic types give `code`, a `glance` row gives `glance`, `eval` and `pairwise` give `judge`, and `manual` gives `human`. A check sits at the lowest tier that can honestly answer it, and it drifts down the ladder as it earns labels: a human row becomes a `glance` row once the criterion carries labels, and a `glance` row becomes a code row once the question is sharp enough to be a tool. Two guards hold this in place. Only code runs on the blocking path, so no `glance`, `eval`, or `pairwise` row runs on the liveness lane or inside a deploy or close gate, and a judged row never gates a deterministic row of the same criterion. A gate runs no judge, but it reads recorded results: an earned judged row's latest fail keeps the criterion open at close. Every Feature also keeps at least one spanning criterion over the whole artifact at the consumer boundary, and the maintainer-side `bunker test --tiers` flags a Feature whose leaves are all `glance` rows as `unspanned`. The `glance` row contract is fixed: type `glance`, a tool cell of the form `glance:<question-file>#<question-id>`, and a JSON question file beside the ISA under `Questions/`. That file carries one typed question and a bounded producer command that emits the structured state to judge. The registry threshold means confidence for every question type, so a noul resolves two-sided and carries a verdict plus the confidence behind it. A row under a shadow caller reports `shadow`, its own status, which counts as neither a pass nor a fail and cannot close a criterion. Every verdict records the sha256 of the artifact it judged, and the call is skipped when the artifact hash, the question, the threshold, and the engine model are all unchanged since the last verdict. Labels that came from a model or from the deterministic layer put the calibration record in the `proxy` state, which never reads earned.

## Choosing a check: tier first, then shape

Tier first. If code can answer, write the assert and stop. If reading is needed and the state already exists (a file, a rendered page, a diff, a log tail, a query result), write a `glance` row that asks one typed question about it. If the output is generated fresh on every trial (a prompt's answer, an agent's run), write an `eval` suite, because pass^k needs trials and the judgment layer cannot generate. A `manual` row holds taste until labels exist.

Shape second, for anything that has to be read. Every engine answer is a probability, so the probability is not what separates the shapes. The question type is, and each one becomes a different piece of code:

| Question | Shape | What the code does with it | Where it lives here |
|---|---|---|---|
| Is this true? | `noul` | an `if` | `llm-assert` in a suite; `kind: noul` in a question file |
| Which of these? (an unordered set) | `choice` | a `switch` | `kind: choice` in a question file; A/B/tie inside a tournament |
| How much? (an ordered ladder) | `score` | a sort, or a threshold | anchored `llm-rubric` in a suite; `kind: score` in a question file |

Critical, high, medium, low is a ladder and can be sorted. Korean, Mexican, Thai cannot, so a question over them is a choice. Ask many small questions rather than one big rubric. A rubric whose levels mix dimensions is several questions crushed into one call, the same failure as a system message packed with instructions in the hope that every one lands. Fall back to a multi-level anchored rubric or a tournament only when the property will not split.

An unearned judgment only flags; an earned confident no fails like a code check. In `Judge.ts` an `llm-assert` goes to the judgment layer as a noul and an anchored `llm-rubric` as a score before any model judge is paid for. A confident answer from a caller in enforce mode resolves the assert, the middle band escalates to the model judge as UNKNOWN, and an unanchored rubric never reaches the engine (it escalates and counts as residue with reason `unanchored`). The full escalation rule is in `References/Progressive.md`.

On the maintainer install a judged miss is one command (the Bunker CLI is maintainer-private and not in the public release; a public install calibrates through a suite with a judged assert and `Tools/Calibrate.ts`). `bunker miss` adds the missing question to the criterion's question file, registers it in shadow, and keeps the state as a labelled case, so the fix is one more question and a kept case rather than a longer prompt. `bunker label` adds a labelled case to a question that exists; `bunker attest` labels a `manual` row. Commands and flags: `Intents/Calibrate.md` § Tool contract, The miss loop.

## Selection, acceptance, and unavailable evidence

A tournament answers which candidate is preferred under a written definition. It never proves the winner meets an absolute bar. A quality criterion carries its own asserts and rubric, or a named principal attestation when calibration is unavailable. Both definitions derive from the owning ISA; neither the word "best" nor a number supplies the standard.

`Tournament.ts` needs at least two distinct candidates and a completed shuffled rerun to verify; `--no-rerun` is diagnostic only. Identical content under different paths is not candidate diversity.

Semantic UNKNOWN stays a miss even under negation. Unavailable evidence and trial counts follow the Ideal State above.

## The canonical path

| Tool | Role |
|------|------|
| `Tools/Assertions.ts` | Deterministic assert engine: 12 types + `not-` negation. Sync, free, no model call. |
| `Tools/Judge.ts` | Model-graded asserts `llm-rubric` (anchored 1–5 → 0–1) and `llm-assert` (TRUE/FALSE/UNKNOWN), plus `judgeTextPairwise`. Asks the judgment layer first (noul for `llm-assert`, score for an anchored `llm-rubric`). System prompts live in `LIFEOS/TOOLS/lib/JudgePrompts.ts`, shared with the vision judge and hashed into every calibration record. UNKNOWN is a miss; an unparseable cheap verdict gets one retry at 'high'. |
| `Tools/Tournament.ts` | The tournament: a bracket in code over an injected pairwise judge (images → VisionJudge pairwise, which runs on Gemini alone (see Gotchas); text → Judge.ts). A flipped winner is position bias and reads as a tie; a different winner on the shuffled rerun reads unstable. The result names generator and judge ids and flags a same-family pair. Exit 0 stable · 1 unstable/all tied · 2 verifier unavailable. `pairwise` rows dispatch here when the maintainer-side `bunker test` row engine or Development Test executes them. |
| `Tools/JudgeLevel.ts` | judge_model alias/id → inference level, capped at 'high' (grading never rides the top rung). |
| `Tools/EvalRunner.ts` | Suite runner: trials, pass^k/pass@k + SEM/CI, calibrated-cheap judge default, regression gates on pass^k, judged-residue metric, transcripts persisted per run. Shared suite validation precedes inference. Exit 0 passed · 1 regressed · 2 verifier unavailable (no run verdict; run.json kept as history; latest.json and EvalState untouched, so the last valid result stays visible). |
| `Tools/Stats.ts` | SEM, 95% CI, paired differences, clustered SEs, power analysis (pure functions). |
| `Tools/Compare.ts` | Paired A/B on one suite: prompts, levels, with/without ablation. Verdict from the paired CI. |
| `LIFEOS/ASSAY/Panel.ts` | The judge panel for comparing producers (models, prompts, lanes) on the same inputs. It handles blinding, word-budget cuts, cross-vendor judges with vendor exclusion, verdict repair and retries, pairwise preferences from rankings, and the length check. The rubric comes from the caller's ISA. `AssaySystem.md` § Judge panel. |
| `Tools/Calibrate.ts` | Judge calibration vs principal labels. EARNED has one definition, `LabelStore.earnedStatus` (`LIFEOS/TOOLS/lib/LabelStore.ts`): the principal's right/wrong labels at agreement ≥ 85% (the registry's bar) with at least the registry's label floor (default 10), and, where labels carry the true class, at least 2 labels per class at ≥ 50% agreement; Cohen's kappa is a reported diagnostic, never part of earned. A record goes STALE when any model in the judge chain, the rubric text, or the label file changes (the one rule: `LIFEOS/TOOLS/lib/Calibration.ts`). Labels from a model or the deterministic layer make the record `proxy`, which never reads earned. `--append-log` appends the Articulation Log block to the owning ISA; `--recheck` re-runs stale records (ModelSync daily, pages only on a drop); `--residue` reports judged residue, judged asserts with no `derived_from`, and judge-ready attested seeds. |
| `Tools/PairwiseCalibrate.ts` | Calibrates one tournament criterion against flipped A/B/tie labels; `Tournament.ts --calibration <set.yaml>` reads its record. |
| `Tools/SuiteManager.ts` | Suite inventory (`list`, `show <suite> [--json]`), `validate [suite]` (a judged suite must keep an adversarial fixture), saturation detection, capability→regression graduation. |
| `Tools/FailureToCase.ts` | One real failure → one draft case skeleton. |
| `Tools/IntentRubric.ts` | A skill intent's `## Ideal State` and `## Anti-criteria` → a suite rubric: one `llm-assert` per Ideal State bullet, one `not-llm-assert` must-not per Anti-criteria bullet, each with `derived_from: <intent>#IS-n|#AC-n`. `suite` builds and validates a whole suite from real prompts. Deterministic. See `Tools/IntentRubric.help.md`. |
| `Tools/Compile.ts` | Compiles an ISA's criteria into staged evals (code, then the judgment layer, then a judge or tournament) written to the ISA's `## Evals` section; `bun Compile.ts <ISA.md> [--dry-run] [--write]`; `bun Compile.ts merge <ISA.md>` folds the proposal in (main session only). See `Tools/Compile.help.md`. |
| `Tools/NarrationMatch.ts` | A narrated video judged shot by shot against the words spoken over it: code tier (blank frames, cross-beat repeats by dHash and asset, sentence coverage, silent shots), then every shot's rest frame plus its words to the VisionJudge panel (provisional). Exit 0 pass · 1 fail · 2 unavailable · 64 usage. See `Tools/NarrationMatch.help.md`. |
| `Tools/VideoEval.ts` | The video eval set: 27 checks over a DA-narrated or HyperFrames video (format, watermark, voice, script, typography, animation quantity and quality, PII), code tier first and judges only on a clean code tier, each memoized by the bytes it reads, one assay receipt bound to the video's sha256. `run --run <slug> | --video <file> [--check id,id] [--judges auto\|always\|never]`. See `Tools/VideoEval.help.md`. |
| `Tools/CompileEstate.ts` | Runs Compile --write on every in-scope ISA (`--scope projects,recent:14d`, shared with `EvalCensus.ts --without-eval`), skipping dirty, pending-merge and current ones; never merges. See `Tools/CompileEstate.help.md`. |

```bash
bun run ${LIFEOS_SKILL_DIR}/Tools/EvalRunner.ts -s <suite> [-t trials] [--json]
bun run ${LIFEOS_SKILL_DIR}/Tools/Assertions.ts   # 16-case self-test
bun run ${LIFEOS_SKILL_DIR}/Tools/Stats.ts        # 6-case self-test
bun run ${LIFEOS_SKILL_DIR}/Tools/Judge.ts        # good-vs-bad discrimination (live inference)
```

## Extended Reference (Doctrine, Image Lane, Harness Integration, Judgment Layer & Gotchas)

For detailed evaluation doctrine, the visual/image eval lane (`ImageEvalRunner.ts`, `VisionJudge.ts`, meaning ladder), harness integration (`ConfigEvalOnChange.ts`, ISA Test Strategy rows), `LIFEOS/ASSAY/Assay.ts` CLI commands (`status`, `report`, `tune`, `alerts`, `drift`, `callers`, `ask`, `ask-many`), operational gotchas, and worked examples, read [References/DoctrineAndGotchas.md](References/DoctrineAndGotchas.md) and [References/VisionJudgeProviders.md](References/VisionJudgeProviders.md).

## Data & Config

Before executing, check `~/.config/LIFEOS/USER/CUSTOMIZATIONS/SKILLS/Assay/` (or `$LIFEOS_USER_DIR/CUSTOMIZATIONS/SKILLS/Assay/`) and apply any `PREFERENCES.md` and `config.json` found there; identity-bound suites and calibration sets live there too. If the directory does not exist, use the skill defaults. First-time setup (accounts, keys, config, a proof it works) is in [Setup.md](Setup.md).
