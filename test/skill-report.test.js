import {
  mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync,
} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {afterAll, expect, test} from 'vitest'

import {
  FINDING_CODE, discoverRoots, findSkill, initSet, readSet, resolveSetPath,
  scanSkills,
} from '../src/domain/index.js'

const work = mkdtempSync(join(tmpdir(), 'lace-skill-report-'))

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

const writeSkill = (root, name, {frontmatter = {}, body = ''} = {}) => {
  const target = join(root, name)
  mkdirSync(target, {recursive: true})
  const meta = Object.entries(frontmatter)
    .map(([key, value]) => `${key}: ${value}`)
  const text = ['---', ...meta, '---', body].join('\n')
  writeFileSync(join(target, 'SKILL.md'), text)
  return {path: join(target, 'SKILL.md'), text}
}

test('finding codes name project docs and first-hop scope explicitly', () => {
  expect(FINDING_CODE.ORPHAN_PROJECT_DOC).toBe('orphan-project-doc')
  expect(FINDING_CODE.BEYOND_FIRST_HOP).toBe('beyond-first-hop')
  expect(Object.values(FINDING_CODE)).toEqual([
    'orphan-project-doc',
    'beyond-first-hop',
    'set-skill-missing',
    'missing-doc-target',
    'broken-anchor',
    'frontmatter-error',
  ])
})

test('readSet distinguishes a missing manifest from an empty set', () => {
  const {projectDir} = fixture()
  const setPath = join(projectDir, 'known-skills.json')

  expect(readSet(setPath)).toEqual({status: 'missing', names: []})

  writeFileSync(setPath, '{"skills": []}\n')
  expect(readSet(setPath)).toEqual({status: 'ok', names: []})
})

test('resolveSetPath prefers the project-local manifest and falls back', () => {
  const {projectDir, homeDir} = fixture()
  const globalPath = join(homeDir, '.agents', 'known-skills.json')
  const localPath = join(projectDir, '.skill-report.json')

  expect(resolveSetPath({projectDir, homeDir})).toBe(globalPath)

  writeFileSync(localPath, '{"skills": []}\n')
  expect(resolveSetPath({projectDir, homeDir})).toBe(localPath)
})

test('readSet fails fast on a manifest with no skills array', () => {
  const {projectDir} = fixture()
  const setPath = join(projectDir, 'known-skills.json')
  writeFileSync(setPath, '{"skills": "coder"}\n')

  expect(() => readSet(setPath)).toThrow(/must be an array/)
})

test('initSet writes a sorted manifest that readSet reads back', () => {
  const {homeDir} = fixture()
  const setPath = join(homeDir, '.agents', 'known-skills.json')

  const written = initSet(['worktree', 'coder'], setPath)

  expect(written.names).toEqual(['coder', 'worktree'])
  expect(readFileSync(setPath, 'utf8'))
    .toBe('{\n  "skills": [\n    "coder",\n    "worktree"\n  ]\n}\n')
  expect(readSet(setPath)).toEqual({status: 'ok', names: ['coder', 'worktree']})
})

test('discoverRoots keeps project roots before global ones and drops non-roots', () => {
  const {projectDir, homeDir} = fixture()
  const projectOpencode = join(projectDir, '.opencode', 'skills')
  const projectAgents = join(projectDir, '.agents', 'skills')
  const globalAgents = join(homeDir, '.agents', 'skills')
  const globalOpencode = join(homeDir, '.config', 'opencode', 'skills')
  for (const root of [projectOpencode, projectAgents, globalAgents, globalOpencode])
    mkdirSync(root, {recursive: true})
  writeFileSync(join(projectDir, '.opencode', 'skill'), 'not a directory')

  expect(discoverRoots({projectDir, homeDir})).toEqual([
    {root: projectOpencode, scope: 'project'},
    {root: projectAgents, scope: 'project'},
    {root: globalAgents, scope: 'global'},
    {root: globalOpencode, scope: 'global'},
  ])
})

test('scanSkills reads frontmatter and file facts', () => {
  const {projectDir, homeDir} = fixture()
  const root = join(projectDir, '.agents', 'skills')
  const {path, text} = writeSkill(root, 'coder', {
    frontmatter: {
      name: 'coder',
      title: 'Coder',
      description: 'Implements a card',
    },
    body: '\nBody.\n',
  })

  const [skill] = scanSkills({projectDir, homeDir})

  expect(skill).toEqual({
    name: 'coder',
    root,
    path,
    scope: 'project',
    chars: text.length,
    mtime: statSync(path).mtime.toISOString(),
    description: 'Implements a card',
    title: 'Coder',
  })
})

test('scanSkills prefers a project-local skill over a global one', () => {
  const {projectDir, homeDir} = fixture()
  const projectRoot = join(projectDir, '.opencode', 'skills')
  const globalRoot = join(homeDir, '.agents', 'skills')
  const local = writeSkill(projectRoot, 'coder', {
    frontmatter: {description: 'project coder'},
  })
  writeSkill(globalRoot, 'coder', {frontmatter: {description: 'global coder'}})

  const [skill] = scanSkills({projectDir, homeDir})

  expect(skill).toMatchObject({
    name: 'coder',
    root: projectRoot,
    path: local.path,
    scope: 'project',
    description: 'project coder',
  })
})

test('scanSkills skips a directory without SKILL.md', () => {
  const {projectDir, homeDir} = fixture()
  const projectRoot = join(projectDir, '.opencode', 'skills')
  const globalRoot = join(homeDir, '.agents', 'skills')
  mkdirSync(join(projectRoot, 'coder'), {recursive: true})
  writeSkill(globalRoot, 'coder', {frontmatter: {description: 'global coder'}})

  const inventory = scanSkills({projectDir, homeDir})

  expect(inventory).toHaveLength(1)
  expect(findSkill(inventory, 'coder')).toMatchObject({root: globalRoot})
  expect(findSkill(inventory, 'missing')).toBeNull()
})

test('scanSkills accepts a skill without frontmatter', () => {
  const {projectDir, homeDir} = fixture()
  const root = join(projectDir, '.agents', 'skills')
  const {path} = writeSkill(root, 'plain', {body: 'Plain body\n'})

  const [skill] = scanSkills({projectDir, homeDir})

  expect(skill).toMatchObject({name: 'plain', path, description: ''})
  expect(skill).not.toHaveProperty('title')
})

test('scanSkills keeps a skill whose frontmatter is not valid YAML', () => {
  const {projectDir, homeDir} = fixture()
  const root = join(projectDir, '.agents', 'skills')
  const target = join(root, 'broken')
  mkdirSync(target, {recursive: true})
  const text = [
    '---',
    'name: broken',
    'description: operator: a colon breaks YAML',
    '---',
    'Body',
  ].join('\n')
  writeFileSync(join(target, 'SKILL.md'), text)

  const [skill] = scanSkills({projectDir, homeDir})

  expect(skill).toMatchObject({
    name: 'broken',
    chars: text.length,
    description: '',
  })
  expect(skill.frontmatterError).toMatch(/bad indentation/)
})
