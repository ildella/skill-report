import fs from 'node:fs'
import path from 'node:path'

export const SKILL_SCOPE = Object.freeze({
  PROJECT: 'project',
  GLOBAL: 'global',
})

const projectRoots = projectDir => [
  path.join(projectDir, '.opencode', 'skill'),
  path.join(projectDir, '.opencode', 'skills'),
  path.join(projectDir, '.agents', 'skills'),
].map(root => ({root, scope: SKILL_SCOPE.PROJECT}))

const globalRoots = homeDir => [
  path.join(homeDir, '.agents', 'skills'),
  path.join(homeDir, '.config', 'opencode', 'skills'),
].map(root => ({root, scope: SKILL_SCOPE.GLOBAL}))

const isDirectory = root =>
  fs.statSync(root, {throwIfNoEntry: false})?.isDirectory() === true

export const discoverRoots = ({projectDir, homeDir}) =>
  [...projectRoots(projectDir), ...globalRoots(homeDir)]
    .filter(({root}) => isDirectory(root))
    .filter((entry, index, all) =>
      all.findIndex(other => other.root === entry.root) === index)
