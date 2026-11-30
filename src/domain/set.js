import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const PROJECT_SET_NAME = '.skill-report.json'

export const projectSetPath = projectDir =>
  path.join(projectDir, PROJECT_SET_NAME)

const globalSetPath = homeDir =>
  path.join(homeDir, '.agents', 'known-skills.json')

export const resolveSetPath = (input = {}) => {
  if (typeof input === 'string')
    return globalSetPath(input)
  const {projectDir, homeDir = os.homedir()} = input
  if (projectDir === undefined)
    return globalSetPath(homeDir)
  const local = projectSetPath(projectDir)
  return fs.existsSync(local) ? local : globalSetPath(homeDir)
}

const parseJson = (raw, setPath) => {
  try {
    return JSON.parse(raw)
  } catch (error) {
    throw new Error(`Invalid skill set at ${setPath}: ${error.message}`, {
      cause: error,
    })
  }
}

const parseSet = (raw, setPath) => {
  const parsed = parseJson(raw, setPath)
  if (!Array.isArray(parsed.skills))
    throw new Error(`Invalid skill set at ${setPath}: "skills" must be an array`)
  if (parsed.skills.some(name => typeof name !== 'string'))
    throw new Error(`Invalid skill set at ${setPath}: every name must be a string`)
  return parsed.skills
}

export function readSet (setPath = resolveSetPath()) {
  if (!fs.existsSync(setPath))
    return {status: 'missing', names: []}
  return {
    status: 'ok',
    names: [...new Set(parseSet(fs.readFileSync(setPath, 'utf8'), setPath))],
  }
}

const compareStrings = (a, b) => {
  if (a === b)
    return 0
  return a < b ? -1 : 1
}

export function initSet (names, setPath = resolveSetPath()) {
  const sorted = [...new Set(names)].toSorted(compareStrings)
  fs.mkdirSync(path.dirname(setPath), {recursive: true})
  fs.writeFileSync(setPath, `${JSON.stringify({skills: sorted}, undefined, 2)}\n`)
  return {path: setPath, names: sorted}
}
