# skill report

`skill-report` reports the chain **global skills → project skills → project
files** for the project it runs in. It is a checker: it exits `1` when a fatal
finding is present, so it can gate a session or a CI step.

## Terminology

- **Global skills** — the installed `SKILL.md` files found under the project
  skill roots and the user skill roots (`~/.agents/skills/`,
  `~/.config/opencode/skills/`), following symlinks. A project-local skill
  shadows a global one with the same name.
- **Project skills** — the project-local `.agents/*.md` rule files that skills
  point at.
- **Project files** — any other project path a skill or a project skill
  references.
- **Set** — the list of skills the report treats as entry points. Only the
  skills in the set are followed; a skill outside it can still be reached
  through a skill-to-skill reference.

## The set

By default the set is every installed skill. No manifest is required.

If a manifest exists, by default `~/.agents/known-skills.json`, the set is
exactly its names, deduplicated:

```json
{
  "skills": [
    "coder",
    "reviewer"
  ]
}
```

A manifest name with no installed skill is fatal (`set-skill-missing`).
Installed skills outside the manifest are simply not selected: there is no
"out of set" finding and no count drift to chase.

`--init-set` writes the manifest from the full installed inventory, sorted by
name. `--set <path>` points the command at another manifest. `--all` forces
every installed skill even when a manifest exists. A positional list overrides
the set for one run.

## Output

Default output is compact and errors-first:

- one header line with the project name, the set size and the set source
  (`all installed skills`, `manifest <path>` or `command-line selection`);
- `findings`, grouped `fatal` → `warning` → `info`, each with code and message;
  a single green line when there are none;
- `project skills`, one line per `.agents/*.md` with green `✓` (reached, with
  compact attribution) or red `✗ ORPHAN`; `README.md` is neutral (`exempt`) and
  never counted;
- a summary line with the fatal/warning/info counts and the exit verdict.

`--verbose` adds the full inventory (scope, path, size, mtime, description),
per-file size/mtime in `project skills`, and the `other files` section.

## Reach

Entry points are the skills in the selected set. Skill-to-skill references
propagate transitively, even into skills outside the set. From every reached
skill, its direct project-skill and file references confer reach — and
traversal stops there. Project-skill-to-project-skill and project-skill-to-file
edges are still extracted, reported and drawn in the mermaid diagram, but they
never confer reach; the fixpoint closes over skills only, so cycles cannot
form. This one-hop scope is deliberate: a project skill mentioned only by
another project skill is an orphan. `.agents/README.md` is exempt from orphan
findings and is inert: it is never an entry point.

## Findings and exit codes

- `orphan-doc` — fatal: a project skill that no skill in the set reaches.
  `.agents/README.md` is exempt from the orphan check but is **not** an entry
  point: mentions inside it (or inside any project skill) do not make another
  one reached — only skills confer reach.
- `set-skill-missing` — fatal: a manifest (or positional) name has no installed
  skill.
- `unreachable-file` — info: files referenced beyond the first reach level,
  from project skills the report deliberately does not traverse; by-design
  visibility, not a problem.
- `missing-doc-target` — warning: a reference points at a missing project
  file. It is `info` when the sentence marks the reference as conditional.
- `frontmatter-error` — warning: a skill frontmatter that does not parse.

Exit codes:

- `0` — no fatal findings. Warnings and info do not fail the command.
- `1` — at least one fatal finding.

## Flags

- `[skills...]` — override the set with these names.
- `--all` — use every installed skill as the set.
- `--set <path>` — manifest path override.
- `--init-set` — write the manifest from the full inventory, print its path and
  count, and exit `0` without reporting.
- `--json` — print the whole graph and findings as JSON.
- `--findings` — print only the findings section and its summary, without the
  inventory or the per-project-skill sections. `--json` still prints the full
  JSON.
- `--verbose` — add the full skill inventory, per-file size/mtime, and the
  `other files` section.
- `--mermaid [path]` — write a mermaid flowchart, default `skill-report.mmd`
  in the current directory. The text report is still printed unless `--json`.
- `--png` — implies `--mermaid` and renders a sibling `.png` with `mmdc`
  (`npx @mermaid-js/mermaid-cli`). If `mmdc` is not on `PATH` the command
  prints a hint and continues.

## Diagram

The mermaid output is a `flowchart LR`. Skill nodes are rounded, file nodes are
rectangles. Missing targets are dashed, orphan project skills are red,
heuristic edges are dashed (`-.->`) and explicit edges are solid (`-->`). Nodes
are grouped by scope and by kind, and the output is deterministic.
