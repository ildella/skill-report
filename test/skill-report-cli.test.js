import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'

import {afterAll, expect, test} from 'vitest'

import {run as skillReportRun} from '../src/cli.js'
import {readSet} from '../src/domain/index.js'
import {runInProcess} from './helpers.js'

const work = mkdtempSync(join(tmpdir(), 'lace-skill-report-cli-'))

afterAll(() => {
  rmSync(work, {recursive: true, force: true})
})

const writeText = (target, text) => {
  mkdirSync(dirname(target), {recursive: true})
  writeFileSync(target, text)
}

const writeSkill = (homeDir, name, body) =>
  writeText(join(homeDir, '.agents', 'skills', name, 'SKILL.md'), body)

const writeDoc = (projectDir, name, text) =>
  writeText(join(projectDir, '.agents', name), text)

const writeSet = (homeDir, names) =>
  writeText(
    join(homeDir, '.agents', 'known-skills.json'),
    `${JSON.stringify({skills: names})}\n`,
  )

const localSetPath = projectDir =>
  join(projectDir, '.skill-report.json')

const writeLocalSet = (projectDir, names) =>
  writeText(localSetPath(projectDir), `${JSON.stringify({skills: names})}\n`)

const fixture = () => {
  const dir = mkdtempSync(join(work, 'case-'))
  const projectDir = join(dir, 'project')
  const homeDir = join(dir, 'home')
  mkdirSync(projectDir, {recursive: true})
  mkdirSync(homeDir, {recursive: true})
  return {projectDir, homeDir}
}

const run = (args, {projectDir, homeDir}) => runInProcess(
  skillReportRun, args, {cwd: projectDir, env: {HOME: homeDir}},
)

const cleanFixture = () => {
  const context = fixture()
  writeSkill(context.homeDir, 'coder', 'Read `.agents/architecture.md`.\n')
  writeDoc(context.projectDir, 'architecture.md', 'Architecture.\n')
  writeSet(context.homeDir, ['coder'])
  return context
}

test('a fatal orphan doc makes the command exit 1', async () => {
  const context = fixture()
  writeSkill(context.homeDir, 'coder', 'Read `.agents/architecture.md`.\n')
  writeDoc(context.projectDir, 'architecture.md', 'Architecture.\n')
  writeDoc(context.projectDir, 'orphan.md', 'Orphan.\n')
  writeSet(context.homeDir, ['coder'])

  const {code, stdout} = await run([], context)

  expect(code).toBe(1)
  expect(stdout).toContain('orphan-project-doc')
  expect(stdout).toContain('.agents/orphan.md')
})

test('a clean graph exits 0', async () => {
  const {code, stdout} = await run([], cleanFixture())

  expect(code).toBe(0)
  expect(stdout).toContain('no findings')
})

test('an installed skill outside a manifest set produces no finding', async () => {
  const context = cleanFixture()
  writeSkill(context.homeDir, 'other', 'Other.\n')

  const {code, stdout} = await run([], context)

  expect(code).toBe(0)
  expect(stdout).toContain('manifest')
  expect(stdout).not.toContain('out-of-set-skills')
})

test('without a manifest every installed skill is the set', async () => {
  const context = fixture()
  writeSkill(context.homeDir, 'coder', 'Read `.agents/architecture.md`.\n')
  writeSkill(context.homeDir, 'other', 'Other.\n')
  writeDoc(context.projectDir, 'architecture.md', 'Architecture.\n')

  const {code, stdout} = await run([], context)

  expect(code).toBe(0)
  expect(stdout).toContain('2 skills in set')
  expect(stdout).toContain('all installed skills')
  expect(stdout).not.toContain('set-missing')
})

test('a manifest name that is not installed is fatal', async () => {
  const context = cleanFixture()
  writeSet(context.homeDir, ['coder', 'ghost'])

  const {code, stdout} = await run([], context)

  expect(code).toBe(1)
  expect(stdout).toContain('set-skill-missing')
  expect(stdout).toContain('ghost')
})

test('--init-set writes the project-local manifest by default', async () => {
  const context = fixture()
  writeSkill(context.homeDir, 'worktree', 'Worktree.\n')
  writeSkill(context.homeDir, 'coder', 'Coder.\n')

  const {code, stdout} = await run(['--init-set'], context)
  const setPath = localSetPath(context.projectDir)

  expect(code).toBe(0)
  expect(stdout).toContain(setPath)
  expect(stdout).toContain('2 skills')
  expect(readFileSync(setPath, 'utf8'))
    .toBe('{\n  "skills": [\n    "coder",\n    "worktree"\n  ]\n}\n')
  expect(readSet(setPath)).toEqual({
    status: 'ok',
    names: ['coder', 'worktree'],
  })
})

test('--init-set --set writes the explicit target', async () => {
  const context = fixture()
  writeSkill(context.homeDir, 'coder', 'Coder.\n')
  const target = join(context.projectDir, 'custom-set.json')

  const {code, stdout} = await run(
    ['--init-set', '--set', 'custom-set.json'], context,
  )

  expect(code).toBe(0)
  expect(stdout).toContain(target)
  expect(readSet(target)).toEqual({status: 'ok', names: ['coder']})
  expect(existsSync(localSetPath(context.projectDir))).toBe(false)
})

test('--json prints the graph and findings', async () => {
  const context = cleanFixture()
  const {stdout} = await run(['--json'], context)
  const parsed = JSON.parse(stdout)

  expect(parsed.projectDir).toBe(context.projectDir)
  expect(parsed.setNames).toEqual(['coder'])
  expect(Array.isArray(parsed.nodes)).toBe(true)
  expect(Array.isArray(parsed.findings)).toBe(true)
})

test('--mermaid writes the default file and still prints the report', async () => {
  const context = cleanFixture()
  const {code, stdout} = await run(['--mermaid'], context)
  const target = join(context.projectDir, 'skill-report.mmd')

  expect(code).toBe(0)
  expect(stdout).toContain(`mermaid: ${target}`)
  expect(stdout).toContain('no findings')
  expect(readFileSync(target, 'utf8')).toContain('flowchart LR')
})

test('--png without mmdc prints a hint and never fails', async () => {
  const context = cleanFixture()
  const {code, stdout} = await run(['--mermaid', '--png'], context)

  expect(code).toBe(0)
  expect(stdout).toContain('mmdc not found')
  expect(readFileSync(
    join(context.projectDir, 'skill-report.mmd'), 'utf8',
  )).toContain('flowchart LR')
})

test('--json --png keeps JSON on stdout and the hint on stderr', async () => {
  const context = cleanFixture()
  const {code, stdout, stderr} = await run(['--json', '--png'], context)

  expect(code).toBe(0)
  expect(JSON.parse(stdout).projectDir).toBe(context.projectDir)
  expect(stderr).toContain('mmdc not found')
})

test('--all selects every installed skill', async () => {
  const context = cleanFixture()
  writeSkill(context.homeDir, 'other', 'Other.\n')

  const {code, stdout} = await run(['--all', '--verbose'], context)

  expect(code).toBe(0)
  expect(stdout).toContain('other  [global]')
  expect(stdout).toContain('all installed skills')
  expect(stdout).not.toContain('out-of-set-skills')
})

test('a positional list replaces the default set', async () => {
  const context = fixture()
  writeSkill(context.homeDir, 'coder', 'Coder.\n')
  writeSkill(context.homeDir, 'other', 'Other.\n')

  const {code, stdout} = await run(['coder'], context)

  expect(code).toBe(0)
  expect(stdout).toContain('command-line selection')
  expect(stdout).toContain('1 skill in set')
})

test('a project-local manifest takes precedence over the global one', async () => {
  const context = cleanFixture()
  writeSkill(context.homeDir, 'other', 'Read `.agents/architecture.md`.\n')
  writeLocalSet(context.projectDir, ['other'])

  const {code, stdout} = await run(['--json'], context)
  const parsed = JSON.parse(stdout)

  expect(code).toBe(0)
  expect(parsed.setNames).toEqual(['other'])
  expect(parsed.setPath).toBe(localSetPath(context.projectDir))
  expect(parsed.setStatus).toBe('manifest')
})

test('without a project-local manifest the global one is used', async () => {
  const context = cleanFixture()

  const {stdout} = await run(['--json'], context)
  const parsed = JSON.parse(stdout)

  expect(parsed.setNames).toEqual(['coder'])
  expect(parsed.setPath)
    .toBe(join(context.homeDir, '.agents', 'known-skills.json'))
})

test('with neither manifest every installed skill is the set', async () => {
  const context = fixture()
  writeSkill(context.homeDir, 'coder', 'Coder.\n')
  writeSkill(context.homeDir, 'other', 'Other.\n')

  const {stdout} = await run(['--json'], context)
  const parsed = JSON.parse(stdout)

  expect(parsed.setStatus).toBe('all')
  expect(parsed.setNames.toSorted()).toEqual(['coder', 'other'])
})

test('--set wins over the project-local manifest', async () => {
  const context = cleanFixture()
  writeSkill(context.homeDir, 'other', 'Read `.agents/architecture.md`.\n')
  writeLocalSet(context.projectDir, ['coder'])
  writeText(
    join(context.projectDir, 'custom.json'),
    `${JSON.stringify({skills: ['other']})}\n`,
  )

  const {stdout} = await run(['--set', 'custom.json', '--json'], context)
  const parsed = JSON.parse(stdout)

  expect(parsed.setNames).toEqual(['other'])
  expect(parsed.setPath).toBe(join(context.projectDir, 'custom.json'))
})

test('positional and --all win over the project-local manifest', async () => {
  const context = cleanFixture()
  writeSkill(context.homeDir, 'other', 'Read `.agents/architecture.md`.\n')
  writeLocalSet(context.projectDir, ['coder'])

  const positional = JSON.parse(
    (await run(['other', '--json'], context)).stdout,
  )
  const all = JSON.parse((await run(['--all', '--json'], context)).stdout)

  expect(positional.setStatus).toBe('override')
  expect(positional.setNames).toEqual(['other'])
  expect(all.setStatus).toBe('all')
  expect(all.setNames.toSorted()).toEqual(['coder', 'other'])
})

test('an invalid project-local manifest is fatal like the global one', async () => {
  const context = cleanFixture()
  const local = localSetPath(context.projectDir)
  writeText(local, '{not json')

  const {code, stderr} = await run([], context)

  expect(code).toBe(1)
  expect(stderr).toContain(`Invalid skill set at ${local}`)
})

test('a project-local manifest with non-array skills is fatal', async () => {
  const context = cleanFixture()
  const local = localSetPath(context.projectDir)
  writeText(local, '{"skills": "coder"}\n')

  const {code, stderr} = await run([], context)

  expect(code).toBe(1)
  expect(stderr).toContain(
    `Invalid skill set at ${local}: "skills" must be an array`,
  )
})
