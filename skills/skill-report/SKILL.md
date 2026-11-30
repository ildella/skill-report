---
name: skill-report
description: Use when verifying the skill→project-skill loading chain in a repository, running the gate, or interpreting orphan findings. Runs skill-report and explains what its findings do and do not mean.
---

# skill-report

Run it from the repository root:

```bash
skill-report
```

Use the gate when a project has `.agents/*.md` rules that installed skills are
supposed to load. It answers one question: can the instruction chain reach
every project skill?

## What we look for

- Fatal orphan: a project skill (a markdown rule file in the project's agents
  directory) that no skill reaches. The directory README is exempt.
- Fatal `set-skill-missing`: a name selected by the manifest is not installed.
- Warning `missing-doc-target`: a reference points at a project file that does
  not exist. It drops to info when the sentence marks the reference as
  conditional.
- Warning `broken-anchor`: a markdown reference carries a `#fragment` that
  matches no heading slug in the target. It drops to info when the sentence
  marks the reference as conditional. Fragments on non-markdown targets are
  not checked.
- Warning `frontmatter-error`: a skill's frontmatter does not parse.

## What we deliberately ignore

- Nesting beyond one hop. Doc→doc edges are visible in the graph but never
  confer reach — this is the anti-cycle decision, not a bug.
- Anchors beyond GitHub-style ATX heading slugs: Setext headings and a full
  GitHub slug port are not covered.
- Multi-file skills: only `SKILL.md` is parsed.
- Heuristic references are marked in the output and may false-positive; prose
  guarded as legacy or deprecated is skipped.
- Broken-English conditionals may warn instead of downgrading to info.
- Creation sentences (a skill saying a document "is stored at" some example
  path) count as references.

## How to act on findings

An orphan means: add a **direct** reference to it from a skill that should load
it. A pointer inside another project skill does not cure it under one-hop: only
skills reach, and only from the selected set.

Do not silence a finding by moving the file to `README.md` or by editing the
manifest unless the skill genuinely should not be loaded.

Run `skill-report --help` for flags and details.
