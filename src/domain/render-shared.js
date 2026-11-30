import {
  bold, cyan, dim, green, red, yellow,
} from 'colorette'

import {
  FINDING_CODE, NODE_KIND, SEVERITY, compareStrings, skillNodeId,
} from './graph-model.js'
import {
  charsLabel, dateLabel, oneLine, scopeLabel,
} from './render-format.js'
import {reachedByLabel} from './reach.js'

const SEVERITY_COLOR = new Map([
  [SEVERITY.FATAL, red],
  [SEVERITY.WARNING, yellow],
  [SEVERITY.INFO, cyan],
])

const SEVERITY_ORDER = [SEVERITY.FATAL, SEVERITY.WARNING, SEVERITY.INFO]

export const setSourceLabel = ({setPath, setStatus} = {}) => {
  if (setStatus === 'override')
    return 'command-line selection'
  if (setStatus === 'manifest')
    return `manifest ${setPath}`
  return 'all installed skills'
}

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

export const countOf = (findings, severity) =>
  findings.filter(finding => finding.severity === severity).length

export const fatalCount = findings => countOf(findings, SEVERITY.FATAL)

export const orphanCount = findings =>
  findings.filter(finding => finding.code === FINDING_CODE.ORPHAN_PROJECT_DOC).length

export const orphanBadge = count =>
  count === 0 ? green('OK') : red(`✗ ${count} orphan`)

export const headerLines = (graph, {setPath, setStatus}) => {
  const installed = graph.inventoryCount ?? graph.nodes
    .filter(node => node.kind === NODE_KIND.SKILL).length
  return [
    `${bold('skill report')}  ${graph.projectDir}`,
    `${bold('set')}           ${setSourceLabel({setPath, setStatus})}`,
    `${bold('inventory')}     ${plural(installed, 'installed skill')}, ` +
    `${graph.setNames.length} in the set`,
  ]
}

export const skillLines = (graph, byId) => {
  if (graph.setNames.length === 0)
    return [dim('  (empty set)')]
  return graph.setNames.toSorted(compareStrings).flatMap(name => {
    const node = byId.get(skillNodeId(name))
    if (node === undefined)
      return `  ${red(name)}  missing — not installed`
    const description = node.description === ''
      ? ''
      : `  ${oneLine(node.description)}`
    const facts = `${charsLabel(node.chars)}  updated ${dateLabel(node.mtime)}`
    return [
      `  ${bold(name)}  [${scopeLabel(node.scope)}]  ${dim(node.path)}`,
      `    ${facts}${description}`,
    ]
  })
}

export const fileLines = (nodes, reach) => nodes.length === 0
  ? [dim('  (none)')]
  : nodes.flatMap(node => {
    const facts = node.exists === true
      ? `${charsLabel(node.chars)}  updated ${dateLabel(node.mtime)}`
      : red('missing')
    return [
      `  ${node.target}  ${facts}`,
      dim(`    reached by: ${reachedByLabel(reach, node.id)}`),
    ]
  })

export const findingLines = findings => {
  if (findings.length === 0)
    return [dim('  none')]
  return SEVERITY_ORDER.flatMap(severity => {
    const group = findings.filter(finding => finding.severity === severity)
    if (group.length === 0)
      return []
    const color = SEVERITY_COLOR.get(severity) ?? cyan
    return [
      `  ${color(severity)}`,
      ...group.flatMap(finding => {
        const subject = finding.subject === null
          ? ''
          : `  ${finding.subject}`
        return [
          `    ${color(finding.code)}${subject}`,
          `      ${finding.message}`,
        ]
      }),
    ]
  })
}

export const findingsBlockLines = graph =>
  graph.findings.length === 0
    ? [green('no findings — all project skills reached')]
    : [bold('findings'), ...findingLines(graph.findings)]

export const summary = findings => {
  if (findings.length === 0)
    return green('findings: none')
  const noun = findings.length === 1 ? 'finding' : 'findings'
  return `${findings.length} ${noun}: ` +
    `${countOf(findings, SEVERITY.FATAL)} fatal, ` +
    `${countOf(findings, SEVERITY.WARNING)} warning, ` +
    `${countOf(findings, SEVERITY.INFO)} info`
}

export const summaryLine = findings => {
  const noun = findings.length === 1 ? 'finding' : 'findings'
  const verdict = fatalCount(findings) === 0 ? green('PASS') : red('FAIL')
  return `${findings.length} ${noun}: ` +
    `${countOf(findings, SEVERITY.FATAL)} fatal, ` +
    `${countOf(findings, SEVERITY.WARNING)} warning, ` +
    `${countOf(findings, SEVERITY.INFO)} info — ${verdict}`
}

export const section = (title, lines) => [bold(title), ...lines]
