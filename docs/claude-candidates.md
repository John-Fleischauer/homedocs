# Candidate rules

Rules an agent thinks this project should have. **Not binding.** John promotes a candidate into
CLAUDE.md, rewrites it, or deletes it. Append; don't edit others' entries.

Format:

```
## YYYY-MM-DD — <rule, one line>
Why: <what goes wrong without it>
From: <PR or issue>
```

## 2026-12-24 — A job changes a fact about the house only through `finishJob` or an explicit edit
Why: the house and the work are separate models; a job that quietly rewrites what a light takes
makes the facts untrustworthy, and one that never asks leaves them out of date.
From: the House and Work pages

## 2026-12-24 — A new thing that comes round again starts with its reminder off
Why: prompts for what nobody forgets teach the family to ignore the rest.
From: the House and Work pages
