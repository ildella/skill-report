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

A manifest is looked up in this order and the first existing file wins:

1. `<project>/.skill-report.json` — project-local, committed with the project;
2. `~/.agents/known-skills.json` — global fallback for projects without one.

Both use the same shape, and the set is exactly its names, deduplicated:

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
finding for the skill itself and no count drift to chase. A project doc only
they reach is still fatal, as `orphan-doc` with category `unreached-in-set`.

`--init-set` writes the project-local manifest from the full installed
inventory, sorted by name, creating the directory if needed. `--set <path>`
points the command at another manifest and wins over the project-local one.
`--all` forces every installed skill even when a manifest exists. A positional
list overrides the set for one run.

## Output

Default output is compact and errors-first:

- one header line with the project name, the set size and the set source
  (`all installed skills`, `manifest <path>` — the active project-local or
  global file — or `command-line selection`);
- `findings`, grouped `fatal` → `warning` → `info`, each with code and message;
  a single green line when there are none;
- `project skills`, one line per `.agents/*.md` with green `✓` (reached, with
  compact attribution), red `✗ ORPHAN` (no installed skill) or yellow
  `✗ UNREACHED` (reached only outside the set); `README.md` is neutral
  (`exempt`) and never counted;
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

Only the set and the skills reached through skill-to-skill edges are parsed and
drawn. An installed skill that no entry point reaches is not a node, and its
refs are not read: the graph is always the selected chain, never the whole
inventory. Every project `.agents/*.md` is still read, because orphan detection
needs all of them.

## Findings and exit codes

- `orphan-doc` — fatal: a project skill that no skill in the set reaches.
  There are two categories, both fatal because the gate is on the selected set:
  a **true orphan** that no installed skill reaches, and an **out-of-set**
  doc reached by an installed skill that the set leaves out. The finding keeps
  its code and severity; `category` is `orphan` or `unreached-in-set` and the
  message names the out-of-set skills when attribution is available.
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
- `broken-anchor` — warning: a markdown reference points at a heading that does
  not exist in the target. It is `info` when the reference is conditional. One
  finding per source, target and fragment.
- `frontmatter-error` — warning: the frontmatter of a parsed skill (in the set
  or reached through the chain) does not parse.

## Anchor validation

A reference may carry a `#fragment`, as in `docs/guide.md#setup`. When the
target file exists and is markdown (`.md` or `.markdown`), the fragment is
checked against the target's ATX headings (`#` through `######`). A fragment
passes when it matches either a GitHub-style slug or an explicit `{#custom-id}`
anchor.

Slugs are computed by lowercasing the heading, replacing whitespace runs with
`-`, and removing punctuation except hyphens and underscores. Repeated headings
get the GitHub suffixes `-1`, `-2`, and so on, in document order. The
`broken-anchor` message lists the available slugs, capped at the first eight
plus a `+N more` count.

Limits: only ATX headings are read (no Setext underlines), and the slug rules
are this approximation of GitHub's, not a full port. Fragments on non-markdown
targets and on missing files are not anchor-checked; a missing file is already
reported by `missing-doc-target`.

Exit codes:

- `0` — no fatal findings. Warnings and info do not fail the command.
- `1` — at least one fatal finding.

## Flags

- `[skills...]` — override the set with these names.
- `--all` — use every installed skill as the set.
- `--set <path>` — manifest path override (wins over the project-local
  manifest).
- `--init-set` — write the project-local `.skill-report.json` from the full
  inventory, print its path and count, and exit `0` without reporting; `--set`
  overrides the target.
- `--json` — print the whole graph and findings as JSON.
- `--findings` — print only the findings section and its summary, without the
  inventory or the per-project-skill sections. `--json` still prints the full
  JSON.
- `--verbose` — add the full skill inventory, per-file size/mtime, and the
  `other files` section.
- `--mermaid [path]` — write a mermaid flowchart, default `skill-report.mmd`
  in the current directory. The text report is still printed unless `--json`.
- `--focus <skill>` — implies `--mermaid` and draws only the named skill, its
  skill-to-skill closure and the docs that closure reaches. The skill must be
  installed; it may be outside the selected set. Findings, the text report and
  the exit code stay on the full set. With `--json`, the graph and findings are
  the real set and a `focus` field names the lens.
- `--png` — implies `--mermaid` and renders a sibling `.png` with `mmdc`
  (`npx @mermaid-js/mermaid-cli`). If `mmdc` is not on `PATH` the command
  prints a hint and continues.

## Diagram

The mermaid output is a `flowchart LR` of the selected chain only: set skills,
skills reached through skill-to-skill edges, every project `.agents/*.md` and
their referenced targets. Skill nodes are rounded, file nodes are rectangles.
Missing targets are dashed, orphans are red (`orphan`, no installed skill) or
grey dashed (`unreached`, reached only by skills outside the selected set),
heuristic edges are dashed (`-.->`) and explicit edges are solid (`-->`).
Nodes are grouped by scope and by kind, and the output is deterministic.

`--focus <skill>` writes the same diagram restricted to one skill's visual
subtree: the focus skill, every skill reachable from it through skill-to-skill
edges, and the docs those skills reference directly. Skills and docs outside
that subtree are omitted, which keeps the picture readable at large inventories.
The report itself, its findings and the exit code are still computed from the
selected set, so `--focus` never changes the gate.
