import {NODE_KIND} from './graph-model.js'
import {SKILL_SCOPE} from './roots.js'

const DOCS_PREFIX = '.agents/'
const DOCUMENT_EXTENSION = '.md'

const SCOPE_LABEL = new Map([
  [SKILL_SCOPE.PROJECT, 'project'],
  [SKILL_SCOPE.GLOBAL, 'global'],
])

export const scopeLabel = scope => SCOPE_LABEL.get(scope) ?? 'unknown'

export const charsLabel = chars => {
  if (chars === undefined)
    return '-'
  if (chars < 1000)
    return `${chars} chars`
  return `${(chars / 1000).toFixed(1)}k chars`
}

export const dateLabel = mtime => mtime === undefined ? '-' : mtime.slice(0, 10)

export const isProjectDoc = node =>
  node.kind === NODE_KIND.FILE &&
  node.target.startsWith(DOCS_PREFIX) &&
  node.target.endsWith(DOCUMENT_EXTENSION) &&
  !node.target.slice(DOCS_PREFIX.length).includes('/')

export const oneLine = text => text.split('\n', 1)[0]
