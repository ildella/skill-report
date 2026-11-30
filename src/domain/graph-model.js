export const NODE_KIND = Object.freeze({
  SKILL: 'skill',
  FILE: 'file',
})

export const SEVERITY = Object.freeze({
  FATAL: 'fatal',
  WARNING: 'warning',
  INFO: 'info',
})

export const FINDING_CODE = Object.freeze({
  ORPHAN_PROJECT_DOC: 'orphan-project-doc',
  BEYOND_FIRST_HOP: 'beyond-first-hop',
  SET_SKILL_MISSING: 'set-skill-missing',
  MISSING_DOC_TARGET: 'missing-doc-target',
  BROKEN_ANCHOR: 'broken-anchor',
  FRONTMATTER_ERROR: 'frontmatter-error',
})

export const ORPHAN_CATEGORY = Object.freeze({
  ORPHAN: 'orphan',
  UNREACHED_IN_SET: 'unreached-in-set',
})

export const README_FILE = 'README.md'

export const SEVERITY_ORDER = Object.freeze({
  fatal: 0,
  warning: 1,
  info: 2,
})

export const compareStrings = (left, right) => {
  if (left === right)
    return 0
  return left < right ? -1 : 1
}

export const skillNodeId = name => `skill:${name}`
export const skillNameOf = id => id.slice('skill:'.length)
export const fileNodeId = target => `file:${target}`
export const fileTargetOf = id => id.slice('file:'.length)

export const finding = (severity, code, subject, message, extra = {}) => ({
  severity,
  code,
  subject,
  message,
  ...extra,
})
