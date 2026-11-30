---
name: skill-report
description: Use when verifying the skill→project-doc chain in a repository, running the gate, or interpreting its findings. Runs skill-report and explains what its findings do and do not mean.
---

# skill-report

Run it from the repository root:

```bash
skill-report
```

Use the gate when a project keeps rule documents in its agents directory and
installed skills are supposed to load them. It answers one question: can the
instruction chain reach every such document? It exits `1` on fatal findings.

## What we look for

- Fatal `orphan-project-doc`: a project doc in the agents directory that no
  skill in the set reaches. The directory README is exempt. Two categories,
  both fatal: `orphan` (no installed skill reaches it) and `unreached-in-set`
  (only skills outside the selected set reach it). The diagram paints them red
  and grey respectively.
- Fatal `set-skill-missing`: a selected skill name is not installed.
- Warning `missing-doc-target`: a reference points at a project file that does
  not exist. It drops to info when the sentence marks the reference as
  conditional.
- Warning `broken-anchor`: a markdown reference carries a `#fragment` that
  matches no heading slug in the target. It drops to info when the reference is
  conditional. Fragments on non-markdown targets are not checked.
- Warning `frontmatter-error`: a skill's frontmatter does not parse.
- Info `beyond-first-hop`: files past the first reach level, not traversed by
  design. Visibility, not a problem.

## What we deliberately ignore

- Nesting beyond one hop. Doc→doc edges are visible in the graph but never
  confer reach — this is the anti-cycle decision, not a bug.
- Anchors beyond GitHub-style ATX heading slugs: Setext headings and a full
  GitHub slug port are not covered.
- Multi-file skills: only the skill's own markdown file is parsed.
- Heuristic references may false-positive; prose guarded as legacy or
  deprecated is skipped.
- Broken-English conditionals may warn instead of downgrading to info.
- Creation sentences (a skill saying a document "is stored at" some example
  path) count as references.

## How to act on findings

An orphan needs a **direct** reference from a skill that should load it. A
pointer inside another project doc does not cure it under one-hop: only skills
confer reach, and only from the selected set.

`unreached-in-set` means the reaching skill is outside the selected set. Curate
the project-local manifest deliberately instead of silencing the finding, and
do not rename the document to README.

The selected set defaults to every installed skill; a project-local manifest
can curate it. Run `skill-report --help` for flags and the findings legend, and
read the design doc for the reach model and details.
