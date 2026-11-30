import {execFile} from 'node:child_process'
import process from 'node:process'
import {promisify} from 'node:util'

import {findInPath} from '../libs/bins.js'

const execFileP = promisify(execFile)
const MAX_BUFFER = 32 * 1024 * 1024

export const isMmdcAvailable = ({env = process.env} = {}) =>
  findInPath('mmdc', {env}) !== undefined

export const renderMermaid = async (input, output, {cwd = process.cwd()} = {}) => {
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
  return {output}
}
