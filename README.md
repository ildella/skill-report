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

## Usage

```bash
skill-report                  # report for the current project
skill-report --findings       # findings and summary only
skill-report --verbose        # inventory, paths and file detail
skill-report --mermaid        # write skill-report.mmd
```

An agent skill for this tool lives in
[skills/skill-report/SKILL.md](skills/skill-report/SKILL.md).

## Set semantics

By default the set is **every installed skill**. No manifest is required.

If `~/.agents/known-skills.json` exists, the set is exactly its `skills`
names; a name in that file with no installed skill is fatal. `--all` forces
every installed skill even when a manifest exists, and a positional list
overrides the set for one run. `--set <path>` points at another manifest.
`--init-set` writes the manifest from the full inventory and exits.

A manifest is only a filter: installed skills outside it are not reported.

## More

- `skill-report --help` for every flag.
- [docs/design.md](docs/design.md) for the reach model and findings.
