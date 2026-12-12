# Assay — Doctrine, Image Lane, Harness Integration, Gotchas & Examples

Extended reference sections extracted from [SKILL.md](../SKILL.md) for Antigravity progressive disclosure (preserving full upstream LifeOS content by Daniel Miessler).

## Doctrine (from Anthropic; encode, don't restate)

- Deterministic first; judges are debt. "Prefer deterministic graders where possible, use LLM graders where necessary." Every judged assert carries a retirement plan: calibration against principal labels, disagreements mined into deterministic asserts, and a per-suite judged residue reported every run and expected to fall. (Shrinkage doctrine: principal directive 2026-08-25.)
- Grade outcomes, not paths. Agents find valid approaches designers did not anticipate. Transcript analysis is for quality signals only, never pass/fail.
- Capability suites start low and graduate; regression suites target ~100% and gate on pass^k. SuiteManager tracks saturation.
- Statistics or it didn't happen. Every score ships with SEM and a 95% CI, never a bare mean; comparisons are paired-difference only; null results check power first; clustered cases use clustered SEs.
- Judge discipline: the judge is never the generator, one dimension per judge, anchored scales, reason before score, UNKNOWN is a miss, and a suite earns the cheap judge only on an EARNED record (thresholds in the Calibrate.ts row above; authoring rules in CreateJudge). Raw agreement alone rewards a constant judge on a skewed set, which is why each class needs its own labels at better-than-coin agreement.
- A judged suite with no earned record is PROVISIONAL and says so everywhere. EvalRunner's report carries `provisional`, its age in days, and the reason; the maintainer-side `bunker test` prints `PROVISIONAL (Nd: reason)`; Pulse shows an amber pill, red past 30 days; a Socrates standing question asks daily whether any judged suite runs uncalibrated. Nothing blocks, but the count stays in sight.
- Eval integrity is adversarial (contamination post, 2026-03). Never publish suite cases as examples; identity-bound suites stay in the USER layer; assume anything published is trained on.
- Never trust a score until you read the transcripts. Every run persists them to `MEMORY/STATE/Evals-Results/<suite>/<run>/run.json`.

## The image lane (visual evals)

Suite-scoped rubric provider selection, private-image consent, capability probes and failure behavior follow [Vision judge providers](VisionJudgeProviders.md). The default rubric judge is the OpenAI + Anthropic panel (see Gotchas); any other provider requires its own current calibration. Image cases share the text runner's prerequisite contract (see Gotchas), and a skipped judgment can never count as catching an adversarial fixture.

Images are graded, never generated, by `Tools/ImageEvalRunner.ts -s <suite>` over the same suite roots and result shape as text. Deterministic layer (`Tools/ImageAsserts.ts`, magick + tesseract, local, no egress): dimensions, aspect, format, max-bytes, luminance bands (dark-ground rule), `ocr-contains`, and `ocr-word-ratio`, the mechanical garbled-text catch. Judged layer (`Tools/VisionJudge.ts`, the OpenAI + Anthropic panel by default; Gemini only when a suite's config entry names Google, on `--public`, or for pairwise): anchored `vision-rubric` asserts (trials apply to judged asserts only; deterministic image checks run once), a `pairwise` CLI for which-of-two verdicts (Gemini only; see Gotchas), and the meaning ladder (`meaning-ladder` asserts; `VisionJudge.ts describe` then `ladder`). The ladder's blind describer sees the image and nothing else (no article, thesis, or title); a text judge then grades the description against the case's `reference:` argument summary on four anchored rungs (unrelated · topic only · argument · specific claim) and never sees the image. Worked example: Art Essay Step 8 (assert gate → blind describer → meaning ladder → flipped `Tournament.ts`), suite `art-meaning-recovery`. A result records generator, describer, and judge ids and flags a same-family pair.

Identity guard: images carrying the principal's likeness are not sent to the vision judge pending explicit clearance. VisionJudge refuses `/headshot/i` paths without `--allow-identity`, suites default `allow_identity: false`, and deterministic asserts remain available for everything. Taste guard: pure-taste dimensions ride pairwise plus principal ratification, never absolute auto-grades.

## Harness integration

- Config-change regression: run `bun LIFEOS/TOOLS/ConfigEvalOnChange.ts` by hand to execute the configured dispositions suite after a behaviour-defining file changes (default `core-dispositions`; override via `LIFEOS/USER/CUSTOMIZATIONS/SKILLS/Assay/config.json` `config_change_suite`).
- ISA and Algorithm: every ISC carries an executable check as a Test Strategy row that Assay resolves at the cheapest honest tier (code assert, then the judgment layer, then a model judge, then the principal); the maintainer-side `bunker test` row engine executes those rows (a public install runs code rows with `bun test ./<path>` and suite rows with `Tools/EvalRunner.ts`), and Development Test and the post-deploy probes call it. A row typed `eval` with a `suite:` dispatches to EvalRunner and its pass^k verdict is the criterion's evidence; `pairwise` dispatches to `Tournament.ts` and its stable winner is the evidence; `glance` stays in the Bunker runner and never enters this skill's runner. A per-ISC `eval` row is required for behavioral, quality, and regression criteria; a separate second-look suite stays elective. Judged rows default to stage 2, so the criterion's asserts run first and a failing one gates the judge; a gated row is never dispatched and never a pass (ISAFormat v2.27.0).
- USER layer: identity-bound suites live in `LIFEOS/USER/CUSTOMIZATIONS/SKILLS/Assay/Suites/`, calibration sets in `.../Calibration/`, never in the public tree.

## Judgment-layer question systems

The runtime is `LIFEOS/ASSAY/`. Status, reports and tuning need no intent; they are direct commands on `Assay.ts`. A readiness question ("is this caller ready to enforce?") is answered from `tune` and `report`, with balanced accuracy, label counts and each blocker by name.

| Command | Answers |
|---|---|
| `bun LIFEOS/ASSAY/Assay.ts status` | every caller's mode, rows and error rate, and whether agreement is computable; exits 1 when an enforced question is under its label floor or rests on proxy ground truth |
| `bun LIFEOS/ASSAY/Assay.ts report --caller <name> [--days N]` | agreement, balanced accuracy and separation per question against the caller's ground truth |
| `bun LIFEOS/ASSAY/Assay.ts tune --caller <name> [--days N] [--step S] [--json]` | threshold sweep, recommended thresholds, and what blocks enforce |
| `bun LIFEOS/ASSAY/Assay.ts alerts` | any caller whose error rate is over its floor (exit 1) |
| `bun LIFEOS/ASSAY/Assay.ts drift` | enforce rows reverted because the engine's model changed |
| `bun LIFEOS/ASSAY/Assay.ts callers [--check-docs]` | the registry, and with `--check-docs` any caller missing its Router data-class row |
| `bun LIFEOS/ASSAY/Assay.ts ask --state <text> --questions <json> [--caller name]` | one ad-hoc call |
| `bun LIFEOS/ASSAY/Assay.ts ask-many --states <jsonl> --questions <json> [--caller name] [--concurrency N]` | the same questions over many states, as a pool |

The question-system tool is `bun LIFEOS/ASSAY/QuestionSystem.ts validate | cases | run | registry-row`; its contract and flags are in `Intents/CreateQuestions.md` § Tools.

## Gotchas

- Frequent liveness probes run with `LIFEOS_INFERENCE_DISABLED`; both the shared text inference path and the vision judge refuse calls under that flag before loading credentials or contacting a provider.
- A lane-liveness suite needs its own `system_prompt`. Under the live DA prompt the assistant treats "reply with exactly one word" as a constitutional format conflict and refuses (Bunker `bunker-eval-lane`, 2026-09-03), a real answer to the wrong question. Suites that test plumbing rather than behavior set a minimal echo `system_prompt`.
- The single-shot agent under test narrates tool calls. EvalRunner injects an `[EVALUATION CONTEXT] no tools, answer directly` suffix; keep it when authoring output-graded cases. Tool-dependent properties belong in RunAgentic.
- The judge default is dynamic. No judge keys in the suite → the level measured by its current EARNED calibration record, else 'high'. Explicit `judge_model`/`judge_level` always wins. A model bump, rubric edit or label edit makes the old record provisional until Calibrate re-runs; earning at medium or high never certifies low.
- Regression pass/fail changed at v2.0.0: the gate is pass^k ≥ threshold (was mean ≥ threshold). Historical `passed` values are not comparable across the boundary.
- A judged suite keeps an adversarial fixture, and the runner grades it every run. Text: `adversarial_output:` on a case, a canned output that passes every deterministic assert on that case; the judge must fail it or the suite fails (`adversarial.missed` in the result). Image: a case with `expect: fail`, an unrelated image that passes the deterministic asserts and must land below the judged threshold. `SuiteManager.ts validate` rejects a judged suite with neither, and rejects a fixture that fails its own deterministic asserts. Without one, a green suite proves nothing about the judge.
- An `llm-rubric` reaches the judgment layer only when every level from 1 to `scale` has an anchor; a partial set such as 1/3/5 reads `unanchored` and goes straight to the model judge (`rubricToScoreQuestion`). Which rubrics reached the judgment layer is each run's `jev.escalate_reason`, a stored field named for the engine retired 2026-10-10 (RunEval § Output format).
- Order matters to a pairwise judge. `judgeTextPairwise` and `VisionJudge pairwise` judge one ordering; only `Tournament.ts` flips. A single unflipped pairwise call is a position-bias measurement, not a preference.
- Deterministic asserts are prerequisites, for text and image alike. They default to `required: true`, run before any judge whatever the YAML order, and a failure skips the judges and zeroes the trial. Suites that relied on deterministic partial credit must opt in with `required: false`, and their scores before and after that change are two series. `is-json` checks the whole output; `contains-json` checks an embedded fragment.
- A judge, rubric, or anchor edit breaks score comparability. Recalibrate and treat the trend as two series.
- `claude plugin eval` is a newer Claude Code command whose flags and schema can change between releases. Wrap it, never bind our suite format to its schema, and re-probe `--help` before relying on flags.
- Legacy v1 suites (`tasks:` format) are diagnosed, not run. EvalRunner returns a named error result so callers (ConfigEvalOnChange) degrade loudly, never silently.
- Image suites with no entry in `USER/CONFIG/vision-judge.json` are judged by the OpenAI + Anthropic panel: both vendors judge each trial, it passes only when both pass, the score is the lower, and a missing vendor gives no verdict. Google is never the default seat; a suite reaches Google only when its config entry names it. The install's provider rulings and their history are in `~/.config/LIFEOS/USER/CUSTOMIZATIONS/SKILLS/Assay/PREFERENCES.md`.
- A perfect dev number after question iteration is a warning, not a result. A CreateQuestions pilot reached a perfect dev score while its holdout landed below both the bar and the baseline question. Only the holdout number and the judged-only margin decide anything, and holdout runs once.
- `decide()` is two-sided: it returns `act: true` for a confident no as well as a confident yes, so a consumer always reads `verdict` before acting. `Chain.ts` `keepWhere` and `judgeThenEscalate` treat only a confident yes as actionable and send a confident no to drop or escalate; a system whose confident no is an answer composes through the policy evaluator (`LIFEOS/ASSAY/Assay.ts`, `LIFEOS/ASSAY/Chain.ts`, read 2026-09-28).
- A new judgment caller needs a row in `LIFEOS/DOCUMENTATION/Router/RouterSystem.md` § Data class per caller, or `Assay.ts callers --check-docs` names it as a missing doc row and exits 1 (`LIFEOS/ASSAY/Assay.ts`, 2026-09-28).
- `bun test` with a bare relative path silently drops every child process's stdout and stderr in Bun 1.3.6, so spawn-based tests fail with empty output. Always prefix the path with `./` (observed 2026-09-11).
- Image tournaments and `VisionJudge.ts pairwise` judge on Gemini alone (`judgeImagePairwise` in `Tools/VisionJudge.ts`), private material included. Whether private material may go to Google is decided by the shared egress check (`LIFEOS/TOOLS/lib/EvaluatorEgress.ts`, its approved-vendor set); when that set excludes Google, every private image tournament exits 2 verifier unavailable. The install's provider rulings and their dates are in `~/.config/LIFEOS/USER/CUSTOMIZATIONS/SKILLS/Assay/PREFERENCES.md` § Judge providers. A pairwise run needs `GOOGLE_API_KEY`; without it the tournament exits 2 (read in code 2026-10-13).

## Examples

**Example 1: Check a produced artifact before handing it over**
```
User: "proof this film against the brief"
→ Proof intent
→ Proof.ts run --artifact film.mp4 --ask brief.md --destination handoff
→ a receipt bound to the film's sha256, with each code fail, flag and unavailable check listed
```

**Example 2: Ask whether a judge can be trusted**
```
User: "is the art-meaning judge any good?"
→ Calibrate intent
→ Calibrate.ts against the principal's labels for that suite
→ an earned, proxy or stale record with agreement per class and the label count against the floor
```

**Example 3: Turn a fuzzy call into judgment-layer questions**
```
User: "turn this inbox triage call into a question system"
→ CreateQuestions intent
→ QuestionSystem.ts validate, then run on dev and once on holdout against one holistic baseline question
→ holdout accuracy, the margin over the baseline, and a saved shadow registry row
```
