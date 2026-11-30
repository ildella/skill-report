# skill-report

A gate for the agent instruction chain: global skills → project skills
(`.agents/*.md`). It reports which installed skills are selected, which project
skills they reach in **one hop**, and exits `1` when a project skill is an
orphan or a selected skill is not installed.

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
skill-report --focus coder    # diagram of coder + its chain + reached docs
```

`--focus <skill>` is a diagram lens only: findings and the exit code still
come from the full selected set.

## Set semantics

By default the set is **every installed skill**. No manifest is required.

A manifest is looked up in this order, and the first one that exists wins:

1. `<project>/.skill-report.json` — project-local, the per-project curation;
2. `~/.agents/known-skills.json` — global fallback.

Both use the same shape, `{ "skills": ["name", ...] }`, and the set is exactly
those names; a name with no installed skill is fatal. `skill-report --init-set`
writes the project-local manifest from the full inventory and exits. `--set
<path>` points at another manifest and wins over the project-local one. `--all`
forces every installed skill, and a positional list overrides the set for one
run.

A manifest is only a filter: installed skills outside it are not reported.

A project doc is still fatal when it is unreached, but the diagram separates a
true orphan (red, no installed skill reaches it) from a doc reached only outside
the set (grey `unreached`).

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
