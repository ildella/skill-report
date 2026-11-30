import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs'
import {dirname, join} from 'node:path'

import {afterAll, expect, test} from 'vitest'

import {run as skillReportRun} from '../src/cli.js'
import {
  NODE_KIND, buildGraph, focusGraph,
} from '../src/domain/index.js'
import {runInProcess} from './helpers.js'

const ROOT = '/tmp/opencode'
mkdirSync(ROOT, {recursive: true})
const work = mkdtempSync(join(ROOT, 'skill-report-focus-'))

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

const chainFixture = () => {
  const context = fixture()
  writeSkill(context.homeDir, 'entry', 'Use the `deep` skill.\n')
  writeSkill(context.homeDir, 'deep', 'Read `.agents/deep-doc.md`.\n')
  writeSkill(context.homeDir, 'unrelated', 'Read `.agents/unrelated-doc.md`.\n')
  writeDoc(context.projectDir, 'deep-doc.md', 'Deep doc.\n')
  writeDoc(context.projectDir, 'unrelated-doc.md', 'Unrelated doc.\n')
  writeDoc(context.projectDir, 'README.md', 'Project instructions.\n')
  return context
}

test('focusGraph keeps the closure and reached docs, drops the rest', () => {
  const {projectDir, homeDir} = chainFixture()
  writeDoc(projectDir, 'stray.md', 'Nothing reaches this.\n')
  const graph = buildGraph({projectDir, homeDir, setNames: ['entry']})

  const focused = focusGraph(graph)
  const ids = focused.nodes.map(node => node.id)
  const nodeIds = new Set(ids)

  expect(focused.nodes
    .filter(node => node.kind === NODE_KIND.SKILL)
    .map(node => node.name)).toEqual(['deep', 'entry'])
  expect(ids).toContain('file:.agents/deep-doc.md')
  expect(ids).not.toContain('file:.agents/unrelated-doc.md')
  expect(ids).not.toContain('file:.agents/stray.md')
  expect(ids).not.toContain('file:.agents/README.md')
  expect(focused.edges.every(edge =>
    nodeIds.has(edge.from) && nodeIds.has(edge.to))).toBe(true)
  expect(focused.edges).toContainEqual(expect.objectContaining({
    from: 'skill:entry', to: 'skill:deep',
  }))
})

test('--focus implies --mermaid and writes the focused diagram', async () => {
  const context = chainFixture()
  writeSet(context.homeDir, ['entry', 'unrelated'])
  const target = join(context.projectDir, 'skill-report.mmd')

  const {code, stdout} = await run(['--focus', 'entry'], context)
  const diagram = readFileSync(target, 'utf8')

  expect(code).toBe(0)
  expect(stdout).toContain(`mermaid: ${target}`)
  expect(diagram).toContain('flowchart LR')
  expect(diagram).toContain('entry [global]')
  expect(diagram).toContain('deep [global]')
  expect(diagram).toContain('.agents/deep-doc.md')
})

test('the focused diagram drops skills outside the focus subtree', async () => {
  const context = chainFixture()
  writeSet(context.homeDir, ['entry', 'unrelated'])
  const target = join(context.projectDir, 'focused.mmd')

  const {code} = await run(
    ['--focus', 'entry', '--mermaid', target], context,
  )
  const diagram = readFileSync(target, 'utf8')

  expect(code).toBe(0)
  expect(diagram).toContain('entry [global]')
  expect(diagram).toContain('deep [global]')
  expect(diagram).toContain('.agents/deep-doc.md')
  expect(diagram).not.toContain('unrelated')
  expect(diagram).not.toContain('README.md')
})

test('--focus leaves findings and the exit code on the real set', async () => {
  const context = chainFixture()
  writeSet(context.homeDir, ['entry'])
  const target = join(context.projectDir, 'focused.mmd')
  const baseline = await run(['--json'], context)
  const focused = await run([
    '--focus', 'entry', '--json', '--mermaid', target,
  ], context)

  expect(focused.code).toBe(baseline.code)
  expect(focused.code).toBe(1)
  expect(JSON.parse(focused.stdout).findings)
    .toEqual(JSON.parse(baseline.stdout).findings)
  expect(JSON.parse(focused.stdout).setNames).toEqual(['entry'])
  expect(JSON.parse(focused.stdout).focus).toBe('entry')
  expect(JSON.parse(focused.stdout).findings)
    .toContainEqual(expect.objectContaining({
      code: 'orphan-project-doc', subject: '.agents/unrelated-doc.md',
    }))
  expect(readFileSync(target, 'utf8'))
    .not.toContain('.agents/unrelated-doc.md')
})

test('--focus on a skill that is not installed is a usage error', async () => {
  const context = chainFixture()
  const target = join(context.projectDir, 'never.mmd')

  const {code, stderr} = await run(
    ['--focus', 'ghost', '--mermaid', target], context,
  )

  expect(code).toBe(1)
  expect(stderr).toContain('focus skill "ghost" is not installed')
  expect(existsSync(target)).toBe(false)
})

test('--focus draws an installed skill outside the selected set', async () => {
  const context = fixture()
  writeSkill(context.homeDir, 'coder', 'Read `.agents/architecture.md`.\n')
  writeSkill(context.homeDir, 'other', 'Use the `deep` skill.\n')
  writeSkill(context.homeDir, 'deep', 'Read `.agents/architecture.md`.\n')
  writeDoc(context.projectDir, 'architecture.md', 'Architecture.\n')
  writeSet(context.homeDir, ['coder'])
  const target = join(context.projectDir, 'other.mmd')

  const {code} = await run(['--focus', 'other', '--mermaid', target], context)
  const diagram = readFileSync(target, 'utf8')

  expect(code).toBe(0)
  expect(diagram).toContain('other [global]')
  expect(diagram).toContain('deep [global]')
  expect(diagram).toContain('.agents/architecture.md')
  expect(diagram).not.toContain('coder')
})
