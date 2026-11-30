import {
  mkdirSync, mkdtempSync, rmSync, writeFileSync,
} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'

import {afterAll, expect, test} from 'vitest'

import {
  FINDING_CODE,
  SEVERITY,
  buildGraph,
} from '../src/domain/index.js'

const work = mkdtempSync(join(tmpdir(), 'lace-skill-report-findings-'))

afterAll(() => {
  rmSync(work, {recursive: true, force: true})
})

const fixture = () => {
  const dir = mkdtempSync(join(work, 'case-'))
  const projectDir = join(dir, 'project')
  const homeDir = join(dir, 'home')
  mkdirSync(projectDir, {recursive: true})
  mkdirSync(homeDir, {recursive: true})
  return {projectDir, homeDir}
}

const writeText = (target, text) => {
  mkdirSync(dirname(target), {recursive: true})
  writeFileSync(target, text)
}

const writeSkill = (root, name, body) =>
  writeText(join(root, name, 'SKILL.md'), body)

const writeDoc = (projectDir, name, text) =>
  writeText(join(projectDir, '.agents', name), text)

const findingsByCode = (graph, code) =>
  graph.findings.filter(finding => finding.code === code)

test('a missing target warns, or informs when the ref is conditional', () => {
  const {projectDir, homeDir} = fixture()
  const root = join(projectDir, '.agents', 'skills')
  writeSkill(root, 'reader', [
    'Read `.agents/missing.md`.',
    '',
    'Read `.agents/optional.md` if exists.',
  ].join('\n'))
  writeDoc(projectDir, 'linker.md', 'See `docs/nope.md`.\n')

  const graph = buildGraph({projectDir, homeDir, setNames: ['reader']})

  expect(findingsByCode(graph, FINDING_CODE.MISSING_DOC_TARGET)
    .map(({severity, subject}) => ({severity, subject}))).toEqual([
    {
      severity: SEVERITY.WARNING,
      subject: '.agents/missing.md',
    },
    {
      severity: SEVERITY.WARNING,
      subject: 'docs/nope.md',
    },
    {
      severity: SEVERITY.INFO,
      subject: '.agents/optional.md',
    },
  ])
  expect(graph.nodes.find(node => node.id === 'file:.agents/optional.md'))
    .toMatchObject({exists: false})
})

test('a referenced project file that exists becomes a node', () => {
  const {projectDir, homeDir} = fixture()
  const root = join(projectDir, '.agents', 'skills')
  writeSkill(root, 'reader', 'Read `.agents/coding.md`.\n')
  writeDoc(projectDir, 'coding.md', 'Read `docs/coding/testing.md`.\n')
  writeText(
    join(projectDir, 'docs', 'coding', 'testing.md'),
    'Testing conventions.\n',
  )

  const graph = buildGraph({projectDir, homeDir, setNames: ['reader']})

  expect(graph.nodes.find(node => node.id === 'file:docs/coding/testing.md'))
    .toMatchObject({exists: true, chars: 'Testing conventions.\n'.length})
  expect(graph.reached).not.toContain('file:docs/coding/testing.md')
  expect(findingsByCode(graph, FINDING_CODE.MISSING_DOC_TARGET)).toEqual([])
})

test('a set name that is not installed is fatal', () => {
  const {projectDir, homeDir} = fixture()
  writeSkill(join(projectDir, '.agents', 'skills'), 'coder', 'Coder.\n')

  const graph = buildGraph({
    projectDir,
    homeDir,
    setNames: ['coder', 'ghost'],
  })

  expect(findingsByCode(graph, FINDING_CODE.SET_SKILL_MISSING)
    .map(({severity, subject, message}) => ({severity, subject, message})))
    .toEqual([{
      severity: SEVERITY.FATAL,
      subject: 'ghost',
      message: 'Skill "ghost" is in the set but not installed',
    }])
})

test('frontmatter errors warn', () => {
  const {projectDir, homeDir} = fixture()
  const root = join(projectDir, '.agents', 'skills')
  writeText(join(root, 'broken', 'SKILL.md'), [
    '---',
    'name: broken',
    'description: operator: a colon breaks YAML',
    '---',
    'Body',
  ].join('\n'))
  writeSkill(root, 'coder', 'Coder.\n')

  const graph = buildGraph({
    projectDir, homeDir, setNames: ['coder', 'broken'],
  })

  expect(findingsByCode(graph, FINDING_CODE.FRONTMATTER_ERROR)
    .map(({severity, subject}) => ({severity, subject}))).toEqual([{
    severity: SEVERITY.WARNING,
    subject: 'broken',
  }])

  const unparsed = buildGraph({projectDir, homeDir, setNames: ['coder']})

  expect(findingsByCode(unparsed, FINDING_CODE.FRONTMATTER_ERROR)).toEqual([])
})

test('files referenced only by an orphan doc are one info finding', () => {
  const {projectDir, homeDir} = fixture()
  const root = join(projectDir, '.agents', 'skills')
  writeSkill(root, 'reader', 'Read `.agents/reached.md`.\n')
  writeDoc(projectDir, 'reached.md', 'Reached.\n')
  writeDoc(projectDir, 'orphan.md', 'Read `docs/one.md` and `docs/two.md`.\n')
  writeText(join(projectDir, 'docs', 'one.md'), 'One.\n')
  writeText(join(projectDir, 'docs', 'two.md'), 'Two.\n')

  const graph = buildGraph({projectDir, homeDir, setNames: ['reader']})

  expect(graph.reached).toContain('file:.agents/reached.md')
  expect(findingsByCode(graph, FINDING_CODE.BEYOND_FIRST_HOP)
    .map(({severity, message}) => ({severity, message}))).toEqual([{
    severity: SEVERITY.INFO,
    message: '2 files beyond the first reach level (not traversed by design): ' +
      'docs/one.md, docs/two.md — referenced by .agents/orphan.md',
  }])
})

test('an empty set reports every project doc as orphaned', () => {
  const {projectDir, homeDir} = fixture()
  writeSkill(
    join(homeDir, '.agents', 'skills'),
    'coder',
    'Read `.agents/x.md`.\n',
  )
  writeDoc(projectDir, 'x.md', 'Doc.\n')
  writeDoc(projectDir, 'README.md', 'Read me.\n')

  const graph = buildGraph({projectDir, homeDir, setNames: []})

  expect(findingsByCode(graph, FINDING_CODE.ORPHAN_PROJECT_DOC)
    .map(finding => finding.subject)).toEqual(['.agents/x.md'])
})
