import {
  mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {afterAll, expect, test} from 'vitest'

import {
  buildGraph, findSkill, scanSkills,
} from '../src/domain/index.js'

const work = mkdtempSync(join(tmpdir(), 'lace-skill-report-symlink-'))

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

test('a symlinked skill directory is inventoried', () => {
  const {projectDir, homeDir} = fixture()
  const real = join(work, 'real-skill')
  mkdirSync(real, {recursive: true})
  writeFileSync(join(real, 'SKILL.md'), 'Linked skill.\n')
  const root = join(homeDir, '.agents', 'skills')
  mkdirSync(root, {recursive: true})
  symlinkSync(real, join(root, 'gstack-qa'), 'dir')

  const inventory = scanSkills({projectDir, homeDir})

  expect(findSkill(inventory, 'gstack-qa'))
    .toMatchObject({name: 'gstack-qa', chars: 'Linked skill.\n'.length})
})

test('a symlinked project doc is a node', () => {
  const {projectDir, homeDir} = fixture()
  const real = join(work, 'real-doc.md')
  writeFileSync(real, '# Doc\n')
  mkdirSync(join(projectDir, '.agents'), {recursive: true})
  symlinkSync(real, join(projectDir, '.agents', 'linked.md'), 'file')

  const graph = buildGraph({projectDir, homeDir, setNames: []})

  expect(graph.nodes.find(node => node.id === 'file:.agents/linked.md'))
    .toMatchObject({exists: true, chars: '# Doc\n'.length})
})

test('dangling symlinks are skipped without crashing', () => {
  const {projectDir, homeDir} = fixture()
  const root = join(homeDir, '.agents', 'skills')
  mkdirSync(root, {recursive: true})
  symlinkSync(join(work, 'missing-skill'), join(root, 'ghost'), 'dir')
  mkdirSync(join(projectDir, '.agents'), {recursive: true})
  symlinkSync(join(work, 'missing-doc.md'), join(projectDir, '.agents', 'ghost.md'))

  expect(scanSkills({projectDir, homeDir})).toEqual([])
  expect(buildGraph({projectDir, homeDir, setNames: []}).nodes).toEqual([])
})
