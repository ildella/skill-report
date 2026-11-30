# skill-report

A gate for the agent instruction chain: global skills → project docs
(`.agents/*.md` rule files). It reports which installed skills are selected,
which project docs they reach in **one hop**, and exits `1` when a project doc
is an orphan (`orphan-project-doc`) or a selected skill is not installed
(`set-skill-missing`).

## Install

```bash
npm install -g github:ildella/skill-report
# or run it without installing
npx github:ildella/skill-report
```

Node 22 or newer, ESM.

## Agent skill

From a checkout, link the bundled skill
([skills/skill-report/SKILL.md](skills/skill-report/SKILL.md)) into the skills
directory:

```bash
ln -s "$(pwd)/skills/skill-report" ~/.agents/skills/skill-report
```

Once installed, the gate parses it as part of the inventory.

## Usage

```bash
skill-report                  # report for the current project
skill-report --findings       # findings and summary only
skill-report --verbose        # inventory, paths and file detail
skill-report --mermaid        # write skill-report.mmd
skill-report --init-set       # write the project-local manifest
skill-report --focus coder    # diagram of coder + its chain + reached docs
```

`--focus <skill>` is a diagram lens only: findings and the exit code still
come from the full selected set.

## Set semantics

By default the set is **every installed skill**. No manifest is required.

The selection precedence, highest first: a positional list, `--all`, `--set
<path>`, the project-local `.skill-report.json`, the global
`~/.agents/known-skills.json`, then every installed skill. Both manifests use
the same shape, `{ "skills": ["name", ...] }`, and the set is exactly those
names; a name with no installed skill is fatal. `skill-report --init-set`
writes the project-local manifest from the full inventory and exits; `--set
<path>` points at another manifest and wins over the project-local one.

A manifest is only a filter: installed skills outside it are not reported.

A project doc is still fatal when it is unreached (`orphan-project-doc`), but
report and diagram separate a true `orphan` (red, no installed skill reaches
it) from a doc reached only outside the set (`unreached-in-set`, grey
`UNREACHED`). Both categories are fatal.

## Findings

| Code | Severity | Meaning |
| --- | --- | --- |
| `orphan-project-doc` | fatal | project doc unreached by any skill in the set |
| `set-skill-missing` | fatal | selected skill name is not installed |
| `missing-doc-target` | warning, info if conditional | reference points at a missing project file |
| `broken-anchor` | warning, info if conditional | markdown fragment matches no heading in target |
| `frontmatter-error` | warning | skill frontmatter does not parse |
| `beyond-first-hop` | info | files past the first reach level, not traversed by design |

Only fatal findings exit `1`; warnings and info do not.

## Anchor validation

A link like `docs/guide.md#setup` is checked against the headings in the target:
when a heading is renamed or deleted, the reader lands nowhere. skill-report
resolves GitHub-style slugs on every run and reports `broken-anchor` with the
source file, the target, the missing fragment and the available slugs. Fix it
by correcting the fragment or restoring the heading. Only ATX headings and
GitHub-style slugs are supported (no Setext).

See [docs/design.md#anchor-validation](docs/design.md#anchor-validation).

## More

- `skill-report --help` for every flag.
- [docs/design.md](docs/design.md) for the reach model and findings.
