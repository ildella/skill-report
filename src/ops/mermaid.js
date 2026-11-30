import {execFile} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import {promisify} from 'node:util'

import {findInPath} from '../libs/bins.js'

const execFileP = promisify(execFile)
const MAX_BUFFER = 32 * 1024 * 1024
const SNAP_ROOT = '/snap/'
const STAGING_DIR = 'skill-report-staging'

const isUnder = (candidate, base) => {
  const relative = path.relative(base, candidate)
  return relative === '' || (
    !relative.startsWith('..') && !path.isAbsolute(relative)
  )
}

export const isSnapBinary = (binary, {realpath = fs.realpathSync} = {}) => {
  if (binary === undefined)
    return false
  if (binary.includes(SNAP_ROOT))
    return true
  try {
    return realpath(binary).includes(SNAP_ROOT)
  } catch {
    return false
  }
}

export const isSnapMmdc = ({env = process.env, realpath} = {}) =>
  isSnapBinary(findInPath('mmdc', {env}), {realpath})

export const pngStagingPlan = ({
  input, output, snap, homeDir = os.homedir(),
}) => {
  if (!snap || (isUnder(input, homeDir) && isUnder(output, homeDir)))
    return {stage: false}
  const stagingDir = path.join(homeDir, STAGING_DIR)
  return {
    stage: true,
    stagingDir,
    input: path.join(stagingDir, `mmdc-${process.pid}.mmd`),
    output: path.join(stagingDir, `mmdc-${process.pid}.png`),
  }
}

export const isMmdcAvailable = ({env = process.env} = {}) =>
  findInPath('mmdc', {env}) !== undefined

const runMmdc = async (input, output, cwd) => {
  try {
    await execFileP('mmdc', ['-i', input, '-o', output], {
      cwd, maxBuffer: MAX_BUFFER,
    })
  } catch (error) {
    const code = Number.isSafeInteger(error.code) ? error.code : 1
    throw new Error(
      `mmdc failed (${code}): ${error.stderr?.trim() || 'no stderr'}`,
      {cause: error},
    )
  }
  return output
}

const removeStaged = plan => {
  for (const file of [plan.input, plan.output]) {
    try {
      fs.rmSync(file, {force: true})
    } catch {}
  }
  try {
    fs.rmdirSync(plan.stagingDir)
  } catch {}
}

const renderStaged = async (plan, input, output) => {
  try {
    fs.mkdirSync(plan.stagingDir, {recursive: true})
    fs.copyFileSync(input, plan.input)
    await runMmdc(plan.input, plan.output, plan.stagingDir)
    fs.mkdirSync(path.dirname(output), {recursive: true})
    fs.copyFileSync(plan.output, output)
  } finally {
    removeStaged(plan)
  }
  return output
}

export const renderMermaid = async (
  input, output, {cwd = process.cwd(), env = process.env} = {},
) => {
  const plan = pngStagingPlan({
    input, output, snap: isSnapMmdc({env}), homeDir: os.homedir(),
  })
  if (!plan.stage)
    return {output: await runMmdc(input, output, cwd)}
  return {output: await renderStaged(plan, input, output)}
}
