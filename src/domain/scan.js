import fs from 'node:fs'
import path from 'node:path'
import matter from '@11ty/gray-matter'

import {discoverRoots} from './roots.js'

export const SKILL_FILE = 'SKILL.md'

const compareStrings = (a, b) => {
  if (a === b)
    return 0
  return a < b ? -1 : 1
}

const isDirectory = target =>
  fs.statSync(target, {throwIfNoEntry: false})?.isDirectory() === true

const skillDirs = root => fs
  .readdirSync(root, {withFileTypes: true})
  .map(entry => entry.name)
  .filter(name => isDirectory(path.join(root, name)))
  .toSorted(compareStrings)

const readFrontmatter = text => {
  try {
    return {data: matter(text).data}
  } catch (error) {
    return {data: {}, frontmatterError: error.message}
  }
}

const skillEntry = ({root, scope}, name) => {
  const skillPath = path.join(root, name, SKILL_FILE)
  if (!fs.existsSync(skillPath))
    return null
  const text = fs.readFileSync(skillPath, 'utf8')
  const {data, frontmatterError} = readFrontmatter(text)
  const mtimeIso = fs.statSync(skillPath).mtime.toISOString()
  return {
    name,
    root,
    path: skillPath,
    scope,
    chars: text.length,
    mtime: mtimeIso,
    description: data.description ?? '',
    ...data.title !== undefined && {title: data.title},
    ...frontmatterError !== undefined && {frontmatterError},
  }
}

export function scanSkills ({projectDir, homeDir}) {
  const found = new Map()
  discoverRoots({projectDir, homeDir}).forEach(entry =>
    skillDirs(entry.root).forEach(name => {
      if (found.has(name))
        return
      const skill = skillEntry(entry, name)
      if (skill !== null)
        found.set(name, skill)
    }))
  return found.values().toArray()
    .toSorted((a, b) => compareStrings(a.name, b.name))
}

export const findSkill = (inventory, name) =>
  inventory.find(skill => skill.name === name) ?? null
