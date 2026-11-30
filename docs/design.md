# skill report

`skill-report` reports the chain **skills → project docs → project files** for
the project it runs in. It is a checker: it exits `1` when a fatal finding is
present, so it can gate a session or a CI step.

## Install

```bash
npm install -g github:ildella/skill-report
# or run it without installing
npx github:ildella/skill-report
```

The package exposes the `skill-report` bin (`src/cli.js`). Node 22 or newer,
ESM.

The bundled agent skill lives in `skills/skill-report/SKILL.md`. From a
checkout, link it into the skills directory:

```bash
ln -s "$(pwd)/skills/skill-report" ~/.agents/skills/skill-report
```

Once linked, the gate parses it as part of the installed inventory.

## Terminology

- **Global skills** — the installed `SKILL.md` files found under the project
  skill roots and the user skill roots (`~/.agents/skills/`,
  `~/.config/opencode/skills/`), following symlinks. A project-local skill
  shadows a global one with the same name.
- **Project docs** — the project-local `.agents/*.md` rule files that skills
  point at. The default report shows them under the `project skills` heading;
  they are files, not installed skills.
- **Project files** — any other project path a skill or a project doc
  references.
- **Set** — the list of skills the report treats as entry points. Only the
  skills in the set are followed; a skill outside it can still be reached
  through a skill-to-skill reference.

## The set

By default the set is every installed skill. No manifest is required.

The selection precedence, highest first:

1. a positional list (`skill-report coder reviewer`);
2. `--all`;
3. `--set <path>`;
4. `<project>/.skill-report.json` — project-local, committed with the project;
5. `~/.agents/known-skills.json` — global fallback for projects without one;
6. every installed skill when no manifest exists.

The two manifests use the same shape, and the set is exactly its names,
deduplicated:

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
they reach is still fatal, as `orphan-project-doc` with category
`unreached-in-set`.

`--init-set` writes the project-local `.skill-report.json` from the full
installed inventory, sorted by name, creating the directory if needed. `--set`
overrides the target path. `--all` forces every installed skill even when a
manifest exists. A positional list overrides the set for one run.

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
skill, its direct project-doc and file references confer reach — and traversal
stops there. Doc→doc and doc→file edges are still extracted, reported and drawn
in the mermaid diagram, but they never confer reach; the fixpoint closes over
skills only, so cycles cannot form. This one-hop scope is deliberate: a project
doc mentioned only by another project doc is an orphan. `.agents/README.md` is
exempt from orphan findings and is inert: it is never an entry point.

Only the set and the skills reached through skill-to-skill edges are parsed and
drawn. An installed skill that no entry point reaches is not a node, and its
refs are not read: the graph is always the selected chain, never the whole
inventory. Every project `.agents/*.md` is still read, because orphan detection
needs all of them.

## Findings and exit codes

| Code | Severity | Meaning |
| --- | --- | --- |
| `orphan-project-doc` | fatal | a project doc (`.agents/*.md`) that no skill in the set reaches; two categories, both fatal |
| `set-skill-missing` | fatal | a manifest or positional name has no installed skill |
| `missing-doc-target` | warning (info if conditional) | a reference points at a missing project file |
| `broken-anchor` | warning (info if conditional) | a markdown reference points at a heading that does not exist in the target |
| `frontmatter-error` | warning | the frontmatter of a parsed skill (in the set or reached) does not parse |
| `beyond-first-hop` | info | files referenced beyond the first reach level, not traversed by design |

`orphan-project-doc` keeps one code and severity for both categories; the
`category` field is `orphan` or `unreached-in-set`:

- **`orphan`** — no installed skill reaches the doc. The diagram paints it red.
- **`unreached-in-set`** — only installed skills outside the set reach the doc.
  The message names those skills when attribution is available, and the diagram
  paints the doc grey. It stays fatal because the gate is on the selected set.

`.agents/README.md` is exempt from the orphan check but is **not** an entry
point: mentions inside it (or inside any project doc) do not make another doc
reached — only skills confer reach.

`beyond-first-hop` is by-design visibility, not a problem: the report lists
files that exist and are referenced by a project doc, but that no skill reaches
directly. Fixing it means adding a direct skill reference, which is usually not
desired.

Findings are grouped `fatal` → `warning` → `info`; within a group the code and
subject sort them deterministically.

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
  inventory or the `project skills` section (one line per project doc). `--json`
  still prints the full JSON.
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
  prints a hint and continues. See the snap staging note below.

## PNG rendering and snap staging

When `mmdc` resolves to a snap-confined binary (`/snap/bin/mmdc` or a realpath
under `/snap/`), it cannot read `/tmp`. If the `.mmd` input or `.png` output
lives outside `$HOME`, the render is staged: both files are copied through a
non-hidden `~/skill-report-staging/` directory, `mmdc` runs there, and the
result is copied back to the requested output. Staging is removed afterwards.

When `mmdc` is not a snap binary, or both paths are already under `$HOME`, no
staging happens and `mmdc` reads and writes the real files directly.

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
