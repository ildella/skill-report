import {
  mkdirSync, mkdtempSync, rmSync, writeFileSync,
} from 'node:fs'
import {dirname, join} from 'node:path'

import {afterAll, expect, test, vi} from 'vitest'

import {run as skillReportRun} from '../src/cli.js'
import {
  FINDING_CODE, SEVERITY, buildGraph, renderMermaid, renderText,
} from '../src/domain/index.js'
import {ORPHAN_CATEGORY} from '../src/domain/graph-model.js'
import {runInProcess} from './helpers.js'

vi.mock('../src/domain/reach.js', async importOriginal => {
  const actual = await importOriginal()
  return {
    ...actual,
    computeReach: vi.fn((...args) => actual.computeReach(...args)),
  }
})

const {computeReach} = await import('../src/domain/reach.js')

const ROOT = '/tmp/opencode'
mkdirSync(ROOT, {recursive: true})
const work = mkdtempSync(join(ROOT, 'skill-report-orphan-kind-'))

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

const fixture = () => {
  const dir = mkdtempSync(join(work, 'case-'))
  const projectDir = join(dir, 'project')
  const homeDir = join(dir, 'home')
  mkdirSync(projectDir, {recursive: true})
  mkdirSync(homeDir, {recursive: true})
  return {projectDir, homeDir}
}

const curatedFixture = () => {
  const context = fixture()
  writeSkill(context.homeDir, 'entry', 'Read `.agents/entry-doc.md`.\n')
  writeSkill(context.homeDir, 'out', 'Read `.agents/outside-doc.md`.\n')
  writeDoc(context.projectDir, 'entry-doc.md', 'Entry doc.\n')
  writeDoc(context.projectDir, 'outside-doc.md', 'Outside doc.\n')
  writeDoc(context.projectDir, 'stray.md', 'Nobody reads this.\n')
  writeDoc(context.projectDir, 'README.md', 'Read me.\n')
  return context
}

const baselineFixture = () => {
  const context = fixture()
  writeSkill(context.homeDir, 'entry', 'Read `.agents/entry-doc.md`.\n')
  writeDoc(context.projectDir, 'entry-doc.md', 'Entry doc.\n')
  writeDoc(context.projectDir, 'outside-doc.md', 'Unreferenced doc.\n')
  writeDoc(context.projectDir, 'stray.md', 'Nobody reads this.\n')
  writeDoc(context.projectDir, 'README.md', 'Read me.\n')
  return context
}

const run = (args, {projectDir, homeDir}) => runInProcess(
  skillReportRun, args, {cwd: projectDir, env: {HOME: homeDir}},
)

const findingsByCode = (graph, code) =>
  graph.findings.filter(finding => finding.code === code)

const orphanBySubject = graph => new Map(
  findingsByCode(graph, FINDING_CODE.ORPHAN_PROJECT_DOC)
    .map(finding => [finding.subject, finding]),
)

test('an out-of-set reach is fatal but categorized unreached-in-set', () => {
  const {projectDir, homeDir} = curatedFixture()

  const graph = buildGraph({projectDir, homeDir, setNames: ['entry']})
  const orphans = orphanBySubject(graph)

  expect(graph.reached).toContain('file:.agents/entry-doc.md')
  expect(graph.nodes.map(node => node.id)).not.toContain('skill:out')
  expect(orphans.get('.agents/outside-doc.md')).toMatchObject({
    severity: SEVERITY.FATAL,
    category: ORPHAN_CATEGORY.UNREACHED_IN_SET,
    message: '.agents/outside-doc.md is not referenced by any skill ' +
      'in the set (reached outside the set by: out)',
  })
  expect(orphans.get('.agents/stray.md')).toMatchObject({
    severity: SEVERITY.FATAL,
    category: ORPHAN_CATEGORY.ORPHAN,
    message: '.agents/stray.md is not referenced by any installed skill',
  })
  expect(orphans.has('.agents/README.md')).toBe(false)
})

test('the text report marks out-of-set docs apart from true orphans', () => {
  const {projectDir, homeDir} = curatedFixture()

  const graph = buildGraph({projectDir, homeDir, setNames: ['entry']})
  const text = renderText(graph)

  expect(text).toContain('✗ .agents/outside-doc.md  UNREACHED')
  expect(text).toContain('✗ .agents/stray.md  ORPHAN')
})

test('classification keeps the gate: both categories exit 1', async () => {
  const curated = await run(['entry', '--json'], curatedFixture())
  const baseline = await run(['entry', '--json'], baselineFixture())
  const parsed = JSON.parse(curated.stdout)
  const findings = parsed.findings
    .filter(finding => finding.code === FINDING_CODE.ORPHAN_PROJECT_DOC)

  expect(curated.code).toBe(1)
  expect(baseline.code).toBe(1)
  expect(curated.code).toBe(baseline.code)
  expect(findings).toHaveLength(2)
  expect(findings.map(finding => finding.category).toSorted())
    .toEqual([ORPHAN_CATEGORY.ORPHAN, ORPHAN_CATEGORY.UNREACHED_IN_SET])
  expect(findings.every(finding => finding.severity === SEVERITY.FATAL))
    .toBe(true)
})

test('mermaid draws unreached and orphan with distinct classes', () => {
  const {projectDir, homeDir} = curatedFixture()

  const diagram = renderMermaid(
    buildGraph({projectDir, homeDir, setNames: ['entry']}),
  )
  const classLines = [...diagram.matchAll(/^  class (\w+) (\w+)$/gmu)]
  const declared = new Set(
    [...diagram.matchAll(/^    (\w+)[[(]/gmu)].map(match => match[1]),
  )

  expect(diagram).toContain(
    'classDef unreached fill:#f3f4f6,stroke:#6b7280,stroke-dasharray: 3 3',
  )
  expect(diagram).toContain('class file__agents_outside_doc_md unreached')
  expect(diagram).toContain('class file__agents_stray_md orphan')
  expect(diagram).not.toContain('class file__agents_outside_doc_md orphan')
  expect(classLines.every(([, key]) => declared.has(key))).toBe(true)
})

test('full-inventory reach is skipped when no doc is orphaned', () => {
  const clean = fixture()
  writeSkill(clean.homeDir, 'entry', 'Read `.agents/entry-doc.md`.\n')
  writeDoc(clean.projectDir, 'entry-doc.md', 'Entry doc.\n')

  computeReach.mockClear()
  buildGraph({projectDir: clean.projectDir, homeDir: clean.homeDir,
    setNames: ['entry']})
  expect(computeReach).toHaveBeenCalledTimes(1)

  computeReach.mockClear()
  const curated = curatedFixture()
  buildGraph({projectDir: curated.projectDir, homeDir: curated.homeDir,
    setNames: ['entry']})
  expect(computeReach).toHaveBeenCalledTimes(2)
})
