import path from 'node:path'
import process from 'node:process'

import {expect, test} from 'vitest'

import {
  isSnapBinary, isSnapMmdc, pngStagingPlan,
} from '../src/ops/mermaid.js'

const home = '/home/tester'

test('pngStagingPlan does not stage when mmdc is not snap', () => {
  const plan = pngStagingPlan({
    input: '/tmp/opencode/diagram.mmd',
    output: '/tmp/opencode/diagram.png',
    snap: false,
    homeDir: home,
  })

  expect(plan).toEqual({stage: false})
})

test('pngStagingPlan does not stage snap when both paths are under home', () => {
  const plan = pngStagingPlan({
    input: path.join(home, 'diagram.mmd'),
    output: path.join(home, 'diagram.png'),
    snap: true,
    homeDir: home,
  })

  expect(plan).toEqual({stage: false})
})

test('pngStagingPlan stages snap input outside home', () => {
  const plan = pngStagingPlan({
    input: '/tmp/opencode/diagram.mmd',
    output: path.join(home, 'diagram.png'),
    snap: true,
    homeDir: home,
  })

  expect(plan).toEqual({
    stage: true,
    stagingDir: path.join(home, 'skill-report-staging'),
    input: path.join(home, 'skill-report-staging', `mmdc-${process.pid}.mmd`),
    output: path.join(home, 'skill-report-staging', `mmdc-${process.pid}.png`),
  })
})

test('pngStagingPlan stages snap output outside home', () => {
  const plan = pngStagingPlan({
    input: path.join(home, 'diagram.mmd'),
    output: '/tmp/opencode/diagram.png',
    snap: true,
    homeDir: home,
  })

  expect(plan.stage).toBe(true)
  expect(plan.input).toBe(
    path.join(home, 'skill-report-staging', `mmdc-${process.pid}.mmd`),
  )
})

test('isSnapBinary recognises a realpath under /snap', () => {
  expect(isSnapBinary('/usr/bin/mmdc', {
    realpath: () => '/snap/core/123/bin/mmdc',
  })).toBe(true)
  expect(isSnapBinary('/snap/bin/mmdc', {
    realpath: () => '/usr/lib/snapd/snapd',
  })).toBe(true)
  expect(isSnapBinary('/usr/bin/mmdc', {
    realpath: () => '/usr/bin/mmdc',
  })).toBe(false)
})

test('isSnapBinary is false when the binary is missing or unresolvable', () => {
  expect(isSnapBinary(undefined)).toBe(false)
  expect(isSnapBinary('/missing/mmdc', {
    realpath: () => {
      throw new Error('ENOENT')
    },
  })).toBe(false)
})

test('isSnapMmdc is false when mmdc is not on PATH', () => {
  expect(isSnapMmdc({env: {PATH: '/nonexistent'}})).toBe(false)
})
