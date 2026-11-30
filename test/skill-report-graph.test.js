import {
  mkdirSync, mkdtempSync, rmSync, writeFileSync,
} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'

import {afterAll, expect, test} from 'vitest'

import {
  FINDING_CODE,
  NODE_KIND,
  SEVERITY,
  buildGraph,
} from '../src/domain/index.js'

const work = mkdtempSync(join(tmpdir(), 'lace-skill-report-graph-'))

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

test('a doc→skill mention does not reach the skill node', () => {
  const {projectDir, homeDir} = fixture()
  writeSkill(join(homeDir, '.agents', 'skills'), 'entry', 'Entry.\n')
  writeDoc(projectDir, 'notes.md', 'The method lives in the `entry` skill.\n')

  const graph = buildGraph({projectDir, homeDir, setNames: ['entry']})

  expect(graph.edges).toContainEqual(expect.objectContaining({
    from: 'file:.agents/notes.md',
    to: 'skill:entry',
    kind: 'skill',
  }))
  expect(graph.reached).toContain('skill:entry')
  expect(graph.reached).not.toContain('file:.agents/notes.md')
  expect(findingsByCode(graph, FINDING_CODE.ORPHAN_PROJECT_DOC)
    .map(finding => finding.subject)).toEqual(['.agents/notes.md'])
})

test('a narrow set keeps unrelated skills and their docs out of the graph', () => {
  const {projectDir, homeDir} = fixture()
  const root = join(homeDir, '.agents', 'skills')
  writeSkill(root, 'entry', 'Use the `deep` skill.\n')
  writeSkill(root, 'deep', 'Read `.agents/deep-doc.md`.\n')
  writeSkill(root, 'unrelated', 'Read `.agents/unrelated-doc.md`.\n')
  writeDoc(projectDir, 'README.md', 'Project instructions.\n')
  writeDoc(projectDir, 'deep-doc.md', 'Deep doc.\n')
  writeDoc(projectDir, 'unrelated-doc.md', 'Unrelated doc.\n')

  const graph = buildGraph({projectDir, homeDir, setNames: ['entry']})

  expect(graph.nodes
    .filter(node => node.kind === NODE_KIND.SKILL)
    .map(node => node.name)).toEqual(['deep', 'entry'])
  expect(graph.edges.filter(edge => edge.from === 'skill:unrelated')).toEqual([])
  expect(graph.reached).toContain('file:.agents/deep-doc.md')
  expect(graph.reached).not.toContain('file:.agents/unrelated-doc.md')
  expect(findingsByCode(graph, FINDING_CODE.ORPHAN_PROJECT_DOC)
    .map(finding => finding.subject)).toEqual(['.agents/unrelated-doc.md'])
})

test('an empty set parses no skill and draws no skill-to-skill edge', () => {
  const {projectDir, homeDir} = fixture()
  writeSkill(join(homeDir, '.agents', 'skills'), 'entry', 'Entry.\n')
  writeDoc(projectDir, 'notes.md', 'The method lives in the `entry` skill.\n')

  const graph = buildGraph({projectDir, homeDir, setNames: []})

  expect(graph.nodes.map(node => node.id)).toEqual(['file:.agents/notes.md'])
  expect(graph.edges).toEqual([])
})

test('reachability crosses an out-of-set skill and its docs', () => {
  const {projectDir, homeDir} = fixture()
  const root = join(homeDir, '.agents', 'skills')
  writeSkill(root, 'entry', 'Use the `deep` skill.\n')
  writeSkill(root, 'deep', 'Read `.agents/deep-doc.md`.\n')
  writeDoc(projectDir, 'README.md', 'Project instructions.\n')
  writeDoc(projectDir, 'deep-doc.md', 'Deep doc.\n')
  writeDoc(projectDir, 'entry-doc.md', 'Orphan doc.\n')

  const graph = buildGraph({projectDir, homeDir, setNames: ['entry']})

  expect(graph.reached).toContain('skill:deep')
  expect(graph.reached).toContain('file:.agents/deep-doc.md')
  expect(graph.reached).not.toContain('file:.agents/entry-doc.md')

  const orphans = findingsByCode(graph, FINDING_CODE.ORPHAN_PROJECT_DOC)
  expect(orphans.map(({severity, subject}) => ({severity, subject}))).toEqual([{
    severity: SEVERITY.FATAL,
    subject: '.agents/entry-doc.md',
  }])
  expect(graph.nodes.find(node => node.id === 'skill:deep'))
    .toMatchObject({kind: NODE_KIND.SKILL, inSet: false, scope: 'global'})
})

test('doc→doc links are drawn but do not carry reachability', () => {
  const {projectDir, homeDir} = fixture()
  const root = join(projectDir, '.agents', 'skills')
  writeSkill(root, 'entry', 'Read `.agents/first.md`.\n')
  writeDoc(projectDir, 'first.md', [
    'Next: [second](second.md).',
    '',
    'More in `.agents/third.md`.',
  ].join('\n'))
  writeDoc(projectDir, 'second.md', 'Second.\n')
  writeDoc(projectDir, 'third.md', 'Third.\n')

  const graph = buildGraph({projectDir, homeDir, setNames: ['entry']})

  expect(graph.edges).toContainEqual(expect.objectContaining({
    from: 'file:.agents/first.md', to: 'file:.agents/second.md',
  }))
  expect(graph.edges).toContainEqual(expect.objectContaining({
    from: 'file:.agents/first.md', to: 'file:.agents/third.md',
  }))
  expect(graph.reached).toContain('file:.agents/first.md')
  expect(graph.reached).not.toContain('file:.agents/second.md')
  expect(graph.reached).not.toContain('file:.agents/third.md')
  expect(findingsByCode(graph, FINDING_CODE.ORPHAN_PROJECT_DOC)
    .map(finding => finding.subject)).toEqual([
    '.agents/second.md', '.agents/third.md',
  ])
})
