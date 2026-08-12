# Evaluation baselines

Baselines are reviewed regression artifacts, not transient test output.

- Add or update a numeric baseline only in a deliberate, separately reviewed
  commit after validating the underlying model-backed evaluation run.
- Record results only for the exact dataset ID and case count they represent.
- Never let a comparison run overwrite the baseline it is evaluating.
- Never update a baseline merely to make a regression pass. Investigate the
  changed behavior and document why accepting the new result is appropriate.
- Do not commit credentials, raw provider responses, or sensitive client data.

No numeric baseline is committed for v0.1. The first baseline should be added
only after an approved representative run exists.

The deterministic oracle is not a model-quality baseline. Its absolute 1.0000
policy is intentionally limited to catching regressions in deterministic
dataset, runner, scorer, reporting, and threshold plumbing.
