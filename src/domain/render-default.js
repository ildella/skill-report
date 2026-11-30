import path from 'node:path'

import {
  bold, dim, green, red,
} from 'colorette'

import {FINDING_CODE} from './graph-model.js'
import {isProjectDoc} from './render-format.js'
import {
  findingsBlockLines, orphanBadge, orphanCount, plural, setSourceLabel,
  summaryLine,
} from './render-shared.js'
import {reachedByLabel} from './reach.js'

const README = '.agents/README.md'

const isReadme = node => node.target === README

const headerLine = (graph, options) =>
  `${bold(path.basename(graph.projectDir))} — ` +
  `${plural(graph.setNames.length, 'skill')} in set — ` +
  `${setSourceLabel(options)}`

const orphanSubjects = graph => new Set(graph.findings
  .filter(finding => finding.code === FINDING_CODE.ORPHAN_DOC)
  .map(finding => finding.subject))

const statusMarker = (node, orphans) => {
  if (isReadme(node))
    return dim('·')
  return orphans.has(node.target) ? red('✗') : green('✓')
}

const statusDetail = (node, graph, orphans) => {
  if (isReadme(node))
    return dim('exempt')
  if (orphans.has(node.target))
    return red('ORPHAN')
  return dim(`reached by ${reachedByLabel(graph.reachedBy, node.id)}`)
}

const projectSkillLine = (node, graph, orphans) => {
  const marker = statusMarker(node, orphans)
  const detail = statusDetail(node, graph, orphans)
  return `  ${marker} ${node.target}  ${detail}`
}

const projectSkillLines = graph => {
  const docs = graph.nodes
    .filter(node => isProjectDoc(node) && node.exists === true)
  if (docs.length === 0)
    return [`${bold('project skills')}  ${green('OK')}`, dim('  (none)')]
  const orphans = orphanSubjects(graph)
  return [
    `${bold('project skills')}  ${orphanBadge(orphanCount(graph.findings))}`,
    ...docs.map(node => projectSkillLine(node, graph, orphans)),
  ]
}

export const renderDefault = (graph, options = {}) => `${[
  headerLine(graph, options),
  '',
  ...findingsBlockLines(graph),
  '',
  ...projectSkillLines(graph),
  '',
  summaryLine(graph.findings),
].join('\n')}\n`
