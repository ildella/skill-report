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
  renderJson,
} from '../src/domain/index.js'
import {headingSlugs, slugify} from '../src/domain/anchors.js'

const work = mkdtempSync(join(tmpdir(), 'lace-skill-report-anchors-'))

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

const anchorGraph = (body, doc = '# Guide\n\n## Setup\n') => {
  const {projectDir, homeDir} = fixture()
  writeSkill(join(projectDir, '.agents', 'skills'), 'reader', body)
  writeDoc(projectDir, 'guide.md', doc)
  return buildGraph({projectDir, homeDir, setNames: ['reader']})
}

test('slugify follows GitHub-style lowercase punctuation removal', () => {
  expect(slugify('Hello, World!')).toBe('hello-world')
  expect(slugify('snake_case and-dash')).toBe('snake_case-and-dash')
  expect(slugify('  Multiple   spaces  ')).toBe('multiple-spaces')
})

test('headingSlugs suffixes duplicates and keeps custom anchors', () => {
  const text = [
    '# Title',
    '## Setup',
    '## Setup',
    '### Deep dive {#custom-id}',
  ].join('\n')

  expect(headingSlugs(text))
    .toEqual(['title', 'setup', 'setup-1', 'deep-dive', 'custom-id'])
})

test('the message caps the available slug list at eight', () => {
  const headings = Array.from({length: 10}, (_, index) =>
    `## Heading ${index + 1}`).join('\n')
  const graph = anchorGraph(
    'Read `.agents/guide.md#missing`.\n',
    `# Guide\n\n${headings}\n`,
  )

  expect(findingsByCode(graph, FINDING_CODE.BROKEN_ANCHOR)[0].message)
    .toContain('(+3 more)')
})

test('a fragment that matches a heading passes', () => {
  const graph = anchorGraph('Read `.agents/guide.md#setup`.\n')

  expect(findingsByCode(graph, FINDING_CODE.BROKEN_ANCHOR)).toEqual([])
})

test('a broken fragment warns with source, target and available slugs', () => {
  const {projectDir, homeDir} = fixture()
  writeSkill(
    join(projectDir, '.agents', 'skills'),
    'reader',
    'Read `.agents/source.md`.\n',
  )
  writeDoc(projectDir, 'source.md', 'See [guide](guide.md#missing).\n')
  writeDoc(projectDir, 'guide.md', '# Guide\n\n## Setup\n')

  const graph = buildGraph({projectDir, homeDir, setNames: ['reader']})

  expect(findingsByCode(graph, FINDING_CODE.BROKEN_ANCHOR)
    .map(({severity, subject, message}) => ({severity, subject, message})))
    .toEqual([{
      severity: SEVERITY.WARNING,
      subject: '.agents/guide.md#missing',
      message: '.agents/source.md links to .agents/guide.md#missing, ' +
        'but that heading is missing (available: guide, setup)',
    }])
})

test('the JSON output carries fragments and the broken-anchor finding', () => {
  const graph = anchorGraph('Read `.agents/guide.md#missing`.\n')
  const parsed = JSON.parse(renderJson(graph))
  const edge = parsed.edges.find(candidate =>
    candidate.to === 'file:.agents/guide.md')

  expect(edge.fragments).toEqual(['missing'])
  expect(parsed.findings.map(finding => finding.code))
    .toContain(FINDING_CODE.BROKEN_ANCHOR)
})

test('a conditional broken fragment drops to info', () => {
  const graph = anchorGraph('Read `.agents/guide.md#missing` if exists.\n')

  expect(findingsByCode(graph, FINDING_CODE.BROKEN_ANCHOR)
    .map(({severity}) => severity)).toEqual([SEVERITY.INFO])
})

test('each source, target and fragment pair yields one finding', () => {
  const graph = anchorGraph(
    'Read `.agents/guide.md#one` and `.agents/guide.md#two`.\n',
  )

  expect(findingsByCode(graph, FINDING_CODE.BROKEN_ANCHOR)
    .map(finding => finding.subject)).toEqual([
    '.agents/guide.md#one',
    '.agents/guide.md#two',
  ])
})

test('fragments on non-markdown targets are not checked', () => {
  const {projectDir, homeDir} = fixture()
  writeSkill(
    join(projectDir, '.agents', 'skills'),
    'reader',
    'Read `.agents/config.json#nope`.\n',
  )
  writeDoc(projectDir, 'config.json', '{"ok": true}\n')

  const graph = buildGraph({projectDir, homeDir, setNames: ['reader']})

  expect(findingsByCode(graph, FINDING_CODE.BROKEN_ANCHOR)).toEqual([])
})

test('a fragment on a missing target is reported as missing, not broken', () => {
  const graph = anchorGraph('Read `.agents/ghost.md#nope`.\n')

  expect(findingsByCode(graph, FINDING_CODE.MISSING_DOC_TARGET)).toHaveLength(1)
  expect(findingsByCode(graph, FINDING_CODE.BROKEN_ANCHOR)).toEqual([])
})

test('a custom explicit anchor is accepted', () => {
  const graph = anchorGraph(
    'Read `.agents/guide.md#custom-id`.\n',
    '# Guide\n\n### Deep dive {#custom-id}\n',
  )

  expect(findingsByCode(graph, FINDING_CODE.BROKEN_ANCHOR)).toEqual([])
})
