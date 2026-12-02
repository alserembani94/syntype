---
name: build-feature
description: Builds a Syntype feature from Atif's agreed spec to release, with a product-manager agent accepting it against the spec and a senior reviewer reviewing the code, both reporting into one round file. Use once Atif has said "proceed" on a feature's plan (after the brainstorm and questions), for any feature bigger than a small change.
---

# Build a feature

The process the ghost (December 2026) was built with: one lead (you) builds in loops; at the end a **product manager** accepts the work against the spec and a **senior reviewer** reviews the code, in parallel; each then sees the other's findings; fixes go round until both sign off; then the `release` skill. Everyone's feedback is kept for the retrospective.

## 1. The round file, before any code

Write `docs/rounds/<date>-<name>.md` with:

- **Spec**: numbered items (S1, S2 …) as Atif agreed them, each checkable. Quote example strings, and say which are **exact** and which are only examples.
- **To do**, by loop: split the feature so each loop ships something whole (the core first, then what reuses it).
- **Questions for Atif**: empty to start. Anything you build that the spec doesn't say (a side effect, a default, a changed setting) goes here **as you build it**, and to Atif before acceptance, never found in review.
- **For the reviewers**: what the product manager and the senior reviewer need before they start, so neither re-opens what's settled or flags what's expected. Ask Atif for any heading you can't fill. Under these headings, each "none" if so:
  - **Exact strings**: the texts that must match word for word (the rest are examples).
  - **Out of scope**: what this feature deliberately doesn't do, and where it's tracked instead.
  - **Decided, don't re-open**: Atif's product decisions, dated, with the reason given.
  - **Acceptable side effects**: changes outside the spec Atif has agreed to (a setting that changes, a default).
  - **Devices and themes**: where it must be checked (phone width, a vision theme, reduced motion, the game artifact).
  - **Data to seed**: what the flows need to exist first (a best run, a leader with a kept log, a signed-in player).
- **Feedback for the retrospective**: one list per agent.

Report the estimate and milestones to Atif, then build.

## 2. Each loop

- **Test-first for logic**: every module of logic (sources, decisions, not only the core) gets its tests before its code. Decisions that span renders (what's locked when, what's held from when) are plain functions with tests; the hook only applies them.
- **State in App**: a feature that adds more than a couple of state variables to App gets its own hook (`src/hooks/`), App only wires it.
- **Measure before review**, not after: the `measure:*` checks the feature touches, before (on `main`) and after, into the doc that owns them. A measurement script grows an option for the feature if it can't see it (`measure:restyle --ghost`).
- **Drive the real app once**, end to end (Playwright on `npx vite`, or `check:controls` against the seeded server), through the flows the spec names: unit tests cover the parts, only the whole flow shows what they miss.
- **Check values, not only that something shows**: any text the feature computes (a line number, seconds, a name) is compared with an independent source in a test; text derived from layout needs a test that reads it.
- `check:changed -- --run` passes, the first-load budget holds (a value import into a module the first load reaches can pull a whole dependency in), commit, push the branch, report the milestone.

## 3. Acceptance and review, in parallel

Launch both in the background, each with only what it needs:

- **Product manager**: [acceptance-brief.md](acceptance-brief.md), with the round file (its **For the reviewers** section included) and the branch.
- **Senior reviewer**: [../fix-round/review-brief.md](../fix-round/review-brief.md), with the diff base `origin/main`, the spec and its **For the reviewers** section, and focus questions on the riskiest parts (state, performance, privacy). The security lens when the feature touches what the brief names.

Then:

1. Record both reports' retrospective notes in the round file as they arrive.
2. Questions only Atif can answer (a product decision either raises) go to Atif, as one question with a recommendation; the answer becomes a spec change, with its tests.
3. Fix everything you accept, test-first where it's a bug; move what you defer to `docs/backlog.md` with a reason.
4. **Round 2**: send each agent your fixes **and the other's round-1 findings**, so each checks nothing in the other's report changes its verdict.
5. Repeat until the product manager **accepts** and the reviewer **approves** (the brief's rules and round cap).

## 4. Release and retrospective

- The `release` skill (two areas or more: its PR route).
- Then offer Atif the retrospective: the round file's feedback, grouped into themes, each turned into a change to a skill, a brief or CLAUDE.md. Once Atif agrees, make them, move what's left to the backlog, and delete the round file in that commit.
