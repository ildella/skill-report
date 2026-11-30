import fs from 'node:fs'
import path from 'node:path'

import {REF_BASE, REF_KIND} from './refs.js'
import {
  NODE_KIND,
  compareStrings,
  fileNodeId,
  fileTargetOf,
  skillNodeId,
} from './graph-model.js'

const DOCS_DIRECTORY = '.agents'
const DOCUMENT_EXTENSION = '.md'

const isDirectory = target =>
  fs.statSync(target, {throwIfNoEntry: false})?.isDirectory() === true

const isFile = target =>
  fs.statSync(target, {throwIfNoEntry: false})?.isFile() === true

const projectDocNames = directory =>
  fs.readdirSync(directory, {withFileTypes: true})
    .filter(entry => entry.name.endsWith(DOCUMENT_EXTENSION))
    .map(entry => entry.name)
    .filter(name => isFile(path.join(directory, name)))
    .toSorted(compareStrings)

export const loadProjectDocs = projectDir => {
  const directory = path.join(projectDir, DOCS_DIRECTORY)
  if (!isDirectory(directory))
    return []
  return projectDocNames(directory).map(name => {
    const absolute = path.join(directory, name)
    return {
      name,
      relative: `${DOCS_DIRECTORY}/${name}`,
      absolute,
      text: fs.readFileSync(absolute, 'utf8'),
      mtime: fs.statSync(absolute).mtime.toISOString(),
    }
  })
}

export const resolveTarget = (ref, {projectDir, sourcePath}) => {
  const base = ref.base === REF_BASE.DOCUMENT ? path.dirname(sourcePath) : projectDir
  const relative = path.relative(projectDir, path.resolve(base, ref.target))
  if (relative.startsWith('..') || path.isAbsolute(relative))
    return null
  return relative.split(path.sep).join('/')
}

const skillNode = (skill, setNames) => ({
  id: skillNodeId(skill.name),
  kind: NODE_KIND.SKILL,
  target: skill.name,
  name: skill.name,
  path: skill.path,
  exists: true,
  chars: skill.chars,
  mtime: skill.mtime,
  scope: skill.scope,
  root: skill.root,
  inSet: setNames.includes(skill.name),
  description: skill.description,
})

const docNode = doc => ({
  id: fileNodeId(doc.relative),
  kind: NODE_KIND.FILE,
  target: doc.relative,
  path: doc.absolute,
  exists: true,
  chars: doc.text.length,
  mtime: doc.mtime,
})

const referencedNode = (projectDir, id) => {
  const target = fileTargetOf(id)
  const absolute = path.join(projectDir, target)
  const stat = fs.statSync(absolute, {throwIfNoEntry: false})
  if (stat?.isFile() !== true)
    return {
      id, kind: NODE_KIND.FILE, target, exists: false,
    }
  return {
    id,
    kind: NODE_KIND.FILE,
    target,
    path: absolute,
    exists: true,
    chars: fs.readFileSync(absolute, 'utf8').length,
    mtime: stat.mtime.toISOString(),
  }
}

const compareNodes = (left, right) => {
  if (left.kind !== right.kind)
    return left.kind === NODE_KIND.SKILL ? -1 : 1
  return compareStrings(left.id, right.id)
}

export const buildNodes = ({
  projectDir, installed, setNames, docs, edges,
}) => {
  const docNodes = docs.map(docNode)
  const documented = new Set(docNodes.map(node => node.id))
  const referenced = edges
    .flatMap(edge => edge.kind === REF_KIND.SKILL ? [] : [edge.to])
    .filter((id, index, all) => all.indexOf(id) === index)
    .filter(id => !documented.has(id))
    .map(id => referencedNode(projectDir, id))
  return [
    ...installed.map(skill => skillNode(skill, setNames)),
    ...docNodes,
    ...referenced,
  ].toSorted(compareNodes)
}
