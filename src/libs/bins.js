import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const isExecutableFile = candidate => {
  const stat = fs.statSync(candidate, {throwIfNoEntry: false})
  if (stat?.isFile() !== true)
    return false
  try {
    fs.accessSync(candidate, fs.constants.X_OK)
    return true
  } catch {
    return false
  }
}

export const findInPath = (name, {env = process.env} = {}) =>
  (env.PATH ?? '')
    .split(path.delimiter)
    .map(dir => path.join(dir === '' ? '.' : dir, name))
    .find(isExecutableFile)
