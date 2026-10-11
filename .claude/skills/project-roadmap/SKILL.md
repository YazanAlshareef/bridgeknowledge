---
name: project-roadmap
description: Write or update a project roadmap as themed milestones, each with its focus and expected features. Use when asked to plan phases, write or revise ROADMAP.md, or turn a long wish list into ordered milestones. In this repo the live plan is docs/TASKS.md; use this skill for a higher-level milestone overview.
---

# Project roadmap

Structure from the MIT-licensed `Dovyski/template` `ROADMAP.md`: an overview
sentence, then one section per milestone, each with a theme and a short list
of expected features.

## Shape

```
# Roadmap

One paragraph: the direction this project is heading.

## M1: <theme, e.g. Basic infrastructure>
Focus: <what this phase is about>. Expected:
- <something the user can do>
- <a capability>

## M2: <theme, e.g. User experience>
...
```

## Rules for this repo

- One theme per milestone. If a milestone has two themes, split it.
- Each feature is something observable (a user can do it, a test proves it),
  not an intention.
- Mark honestly: done, in progress, planned, blocked (and on whom). Never list
  planned work as done.
- Link each milestone to its tracking place (`docs/TASKS.md` section, GitHub
  milestone or issue). Do not duplicate the task list here.
- Keep it short enough to scan. Detail belongs in `docs/TASKS.md`.
