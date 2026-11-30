import process from 'node:process'
import {inspect} from 'node:util'

const textOf = part => typeof part === 'string'
  ? part
  : inspect(part, {depth: null, colors: false})

const capture = (target, method, chunks) => {
  const original = target[method]
  target[method] = (...parts) => {
    chunks.push(parts.map(textOf).join(' '))
    return true
  }
  return () => {
    target[method] = original
  }
}

const clearEnv = () => {
  for (const key of Object.keys(process.env))
    delete process.env[key]
}

const replaceEnv = env => {
  const previous = {...process.env}
  clearEnv()
  Object.assign(process.env, Object.fromEntries(
    Object.entries(env).filter(([, value]) => value !== undefined),
  ))
  return () => {
    clearEnv()
    Object.assign(process.env, previous)
  }
}

const invoke = async (run, args, cwd, err) => {
  const previousCwd = process.cwd()
  const previousExitCode = process.exitCode
  try {
    process.chdir(cwd ?? previousCwd)
    process.exitCode = undefined
    return await run(['node', 'skill-report', ...args])
  } catch (error) {
    err.push(`${error.message}\n`)
    return error?.exitCode ?? 1
  } finally {
    process.chdir(previousCwd)
    process.exitCode = previousExitCode
  }
}

export const runInProcess = async (
  run, args, {cwd, env = process.env} = {},
) => {
  const out = []
  const err = []
  const restores = [
    capture(process.stdout, 'write', out),
    capture(console, 'log', out),
    capture(console, 'info', out),
    capture(process.stderr, 'write', err),
    capture(console, 'warn', err),
    capture(console, 'error', err),
  ]
  const restoreEnv = replaceEnv({NO_COLOR: '1', ...env})
  const code = await invoke(run, args, cwd, err)
  restoreEnv()
  for (const restore of restores)
    restore()
  return {code, stdout: out.join(''), stderr: err.join('')}
}
