import path from 'node:path'

import {
  bold, dim, green, red, yellow,
} from 'colorette'

import {FINDING_CODE, ORPHAN_CATEGORY} from './graph-model.js'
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

const orphanCategories = graph => new Map(graph.findings
  .filter(finding => finding.code === FINDING_CODE.ORPHAN_PROJECT_DOC)
  .map(finding => [
    finding.subject,
    finding.category ?? ORPHAN_CATEGORY.ORPHAN,
  ]))

const statusMarker = (node, orphans) => {
  if (isReadme(node))
    return dim('·')
  const category = orphans.get(node.target)
  if (category === undefined)
    return green('✓')
  return category === ORPHAN_CATEGORY.UNREACHED_IN_SET
    ? yellow('✗')
    : red('✗')
}

const statusDetail = (node, graph, orphans) => {
  if (isReadme(node))
    return dim('exempt')
  const category = orphans.get(node.target)
  if (category === undefined)
    return dim(`reached by ${reachedByLabel(graph.reachedBy, node.id)}`)
  return category === ORPHAN_CATEGORY.UNREACHED_IN_SET
    ? yellow('UNREACHED')
    : red('ORPHAN')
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
  const orphans = orphanCategories(graph)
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
