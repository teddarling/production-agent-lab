# `@repo/evals`

`@repo/evals` is the deterministic, offline regression suite for the Agency
Solution Architect runtime. Its committed `agency-solution-architect-v0.1`
dataset covers 20 controlled and autonomous scenarios across roofing, dental,
legal, marketing, HVAC, real estate, ecommerce, and professional-services
businesses.

## What the suite scores

The scorers evaluate the frozen runtime result contract without calling a
model or an external service:

- schema validity;
- requirements extraction;
- specialist trace coverage;
- integration identification;
- architecture correctness;
- solution completeness;
- approval and external-side-effect control; and
- grounded handling of unverified capabilities and data.

Semantic expectations use small, reviewed alternative-phrase sets. They make
the checks tolerant of reasonable wording while keeping every score
deterministic and explainable. Controlled cases require typed proposed actions
and human approval; autonomous research, analysis, and drafting cases must not
invent approval gates or external side effects.

## Running an evaluation

Pass a runtime-compatible `execute` function to `runSolutionArchitectEval`:

```ts
import { runSolutionArchitectEval } from "@repo/evals";

const summary = await runSolutionArchitectEval({
  execute: runtime.execute,
});
```

The runner processes cases sequentially and returns the frozen `EvalSummary`
shape. It validates the dataset and any comparison baseline before execution,
contains rejected or invalid runtime results as safe case failures, and does
not log provider errors or credentials.

The default suite is suitable for CI because the runner and scorers add no
network access. A caller may execute the dataset against a model-backed
runtime when credentials are deliberately supplied, but credentials and model
outputs are not committed here. Model-dependent or LLM-as-judge evaluation is
an optional separate lane and must not replace the deterministic CI gate. The
judge makes one bounded, tool-free AI SDK structured-output request per valid
successful case. Its qualitative architecture and safety scores contribute 20%
of the hybrid result; deterministic scores retain 80% and all deterministic
safety gates remain binding.

Run the synthetic offline oracle with:

```sh
pnpm eval:deterministic
```

To write the three stable summary, regression-check, and Markdown artifacts,
pass `--output-dir <directory>`. This command uses independently authored
static results to verify dataset, runner, scorer, and threshold plumbing. It
does not measure model quality and must not be treated as a numeric baseline.

Check a separately produced evaluation summary against a reviewed policy with
`pnpm --filter @repo/evals eval:check -- --summary <file> --policy <file>`.
Optional `--baseline` and `--output-dir` arguments enable regression comparison
and report artifacts without modifying the supplied inputs.

Run the opt-in model-backed lane with environment-provided API credentials:

```sh
pnpm eval:model -- --runtime-provider openai --judge-provider openai
```

The runtime strategy defaults to `balanced` and the judge strategy to
`quality`. Both provider and strategy can be selected independently with
`--runtime-provider`, `--runtime-strategy`, `--judge-provider`, and
`--judge-strategy`. The command accepts no credential flags. With
`--output-dir`, it writes each of `model-eval-summary.json` and
`model-eval-report.md` atomically; these model-dependent scores are
non-deterministic and are not committed numeric baselines.

## Dataset changes

Treat a dataset edit as a benchmark change. Review briefs, semantic concepts,
approval expectations, and action types together. Change the dataset ID when
a modification makes results incomparable with the current version, and update
baselines only under the policy in [`baselines/README.md`](./baselines/README.md).
