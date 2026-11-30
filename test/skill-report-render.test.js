import {
  mkdirSync, mkdtempSync, rmSync, writeFileSync,
} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'

import {afterAll, expect, test} from 'vitest'

import {
  buildGraph, renderFindings, renderJson, renderMermaid, renderText,
} from '../src/domain/index.js'

const work = mkdtempSync(join(tmpdir(), 'lace-skill-report-render-'))

afterAll(() => {
  rmSync(work, {recursive: true, force: true})
})

const writeText = (target, text) => {
  mkdirSync(dirname(target), {recursive: true})
  writeFileSync(target, text)
}

const writeSkill = (root, name, body) =>
  writeText(join(root, name, 'SKILL.md'), body)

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

const graphFixture = () => {
  const {projectDir, homeDir} = fixture()
  const root = join(homeDir, '.agents', 'skills')
  writeSkill(root, 'coder', [
    'Read `.agents/architecture.md`.',
    '',
    'The .agents/ docs (`notes`) explain.',
    '',
    'Read `.agents/missing.md` if exists.',
  ].join('\n'))
  writeSkill(root, 'other', 'Other.\n')
  writeDoc(projectDir, 'architecture.md', 'Architecture.\n')
  writeDoc(projectDir, 'notes.md', 'Notes.\n')
  writeDoc(projectDir, 'orphan.md', 'Orphan.\n')
  writeDoc(projectDir, 'README.md', 'Read me.\n')
  return buildGraph({projectDir, homeDir, setNames: ['coder']})
}

test('renderText prints compact findings and project skills by default', () => {
  const text = renderText(graphFixture(), {setPath: '/tmp/known-skills.json'})

  expect(text).toContain('findings')
  expect(text).toContain('orphan-project-doc')
  expect(text).toContain('.agents/orphan.md')
  expect(text).toContain('project skills')
  expect(text).toContain('✓ .agents/architecture.md')
  expect(text).toContain('reached by coder (heuristic)')
  expect(text).toContain('✗ .agents/orphan.md')
  expect(text).toContain('ORPHAN')
  expect(text).toContain('2 findings: 1 fatal, 0 warning, 1 info — FAIL')
  expect(text).not.toContain('skills in set')
  expect(text).not.toContain('other files')
  expect(text).not.toContain('chars')
})

test('renderText reports a clean project skills section as OK', () => {
  const {projectDir, homeDir} = fixture()
  const root = join(homeDir, '.agents', 'skills')
  writeSkill(root, 'coder', 'Read `.agents/architecture.md`.\n')
  writeDoc(projectDir, 'architecture.md', 'Architecture.\n')
  writeDoc(projectDir, 'README.md', 'Read me.\n')

  const text = renderText(
    buildGraph({projectDir, homeDir, setNames: ['coder']}),
    {setPath: '/tmp/known-skills.json'},
  )

  expect(text).toContain('no findings — all project skills reached')
  expect(text).toContain('project skills  OK')
  expect(text).toContain('✓ .agents/architecture.md')
  expect(text).toContain('· .agents/README.md  exempt')
  expect(text).toContain('0 findings: 0 fatal, 0 warning, 0 info — PASS')
})

test('renderText --verbose restores the inventory and file detail', () => {
  const text = renderText(graphFixture(), {
    setPath: '/tmp/known-skills.json', verbose: true,
  })

  expect(text).toContain('skills in set')
  expect(text).toContain('coder  [global]')
  expect(text).toContain('project skills')
  expect(text).toContain('other files')
  expect(text).toContain('reached by: coder (heuristic)')
  expect(text).toContain('chars')
  expect(text).toMatch(/updated 20\d\d/)
})

test('renderFindings prints findings and summary without the inventory', () => {
  const text = renderFindings(graphFixture())

  expect(text).toContain('findings')
  expect(text).toContain('orphan-project-doc')
  expect(text).toContain('.agents/orphan.md')
  expect(text).toContain('2 findings: 1 fatal, 0 warning, 1 info')
  expect(text).not.toContain('skills in set')
  expect(text).not.toContain('project skills')
  expect(text).not.toContain('other files')
  expect(text).not.toContain('reached by')
})

test('renderJson serializes the whole graph', () => {
  const graph = graphFixture()
  const parsed = JSON.parse(renderJson(graph))

  expect(parsed.projectDir).toBe(graph.projectDir)
  expect(parsed.setNames).toEqual(['coder'])
  expect(parsed.nodes).toHaveLength(graph.nodes.length)
  expect(parsed.edges).toHaveLength(graph.edges.length)
  expect(parsed.findings).toHaveLength(graph.findings.length)
})

test('renderMermaid draws scoped subgraphs, dashed heuristics and classes', () => {
  const mermaid = renderMermaid(graphFixture())

  expect(mermaid).toContain('flowchart LR')
  expect(mermaid).toContain('subgraph skills_global["global skills"]')
  expect(mermaid).toContain('subgraph project_docs["project skills"]')
  expect(mermaid).toContain('skill_coder(["coder [global]"])')
  expect(mermaid).toContain('file__agents_architecture_md[".agents/architecture.md')
  expect(mermaid).toContain('skill_coder --> file__agents_architecture_md')
  expect(mermaid).toContain('skill_coder -.-> file__agents_notes_md')
  expect(mermaid).toContain('classDef orphan')
  expect(mermaid).toContain('class file__agents_orphan_md orphan')
  expect(mermaid).toContain('classDef missing')
  expect(mermaid).toContain('class file__agents_missing_md missing')
  expect(mermaid).toContain('stroke-dasharray')
})
