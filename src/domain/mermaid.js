import {
  FINDING_CODE, NODE_KIND, ORPHAN_CATEGORY, fileNodeId,
} from './graph-model.js'
import {REF_CONFIDENCE} from './refs-model.js'
import {SKILL_SCOPE} from './roots.js'
import {
  charsLabel, isProjectDoc, scopeLabel,
} from './render-format.js'

const GROUPS = [
  ['skills_project', 'project skills'],
  ['skills_global', 'global skills'],
  ['project_docs', 'project skills'],
  ['other_files', 'other files'],
]

const STYLE = [
  '  classDef orphan fill:#fee2e2,stroke:#b91c1c,stroke-width:2px',
  '  classDef unreached fill:#f3f4f6,stroke:#6b7280,stroke-dasharray: 3 3',
  '  classDef missing stroke-dasharray: 5 5,stroke:#b91c1c',
]

const escapeLabel = text => text.replaceAll('"', '\'')

const nodeKey = id => id.replaceAll(/\W/g, '_')

const keyIndex = nodes => {
  const taken = new Map()
  return new Map(nodes.map(node => {
    const base = nodeKey(node.id)
    const count = taken.get(base) ?? 0
    taken.set(base, count + 1)
    return [node.id, count === 0 ? base : `${base}_${count}`]
  }))
}

const groupOf = node => {
  if (node.kind === NODE_KIND.SKILL)
    return node.scope === SKILL_SCOPE.PROJECT
      ? 'skills_project'
      : 'skills_global'
  return isProjectDoc(node) ? 'project_docs' : 'other_files'
}

const fileLabel = node => {
  const facts = node.exists === true ? charsLabel(node.chars) : 'missing'
  return `${node.target} (${facts})`
}

const labelOf = node => node.kind === NODE_KIND.SKILL
  ? `${node.name} [${scopeLabel(node.scope)}]`
  : fileLabel(node)

const declaration = (key, node) => node.kind === NODE_KIND.SKILL
  ? `    ${key}(["${escapeLabel(labelOf(node))}"])`
  : `    ${key}["${escapeLabel(labelOf(node))}"]`

const subgraph = (id, title, nodes, keys) => nodes.length === 0
  ? []
  : [
    `  subgraph ${id}["${title}"]`,
    ...nodes.map(node => declaration(keys.get(node.id), node)),
    '  end',
  ]

const edgeLine = (edge, keys) => {
  const arrow = edge.confidence === REF_CONFIDENCE.HEURISTIC ? '-.->' : '-->'
  return `  ${keys.get(edge.from)} ${arrow} ${keys.get(edge.to)}`
}

const compareEdges = (left, right) => {
  const a = `${left.from}|${left.to}`
  const b = `${right.from}|${right.to}`
  if (a === b)
    return 0
  return a < b ? -1 : 1
}

const classLines = (keys, ids, className) => ids
  .filter(id => keys.has(id))
  .map(id => `  class ${keys.get(id)} ${className}`)

const orphanIds = (graph, category) => graph.findings
  .filter(finding => finding.code === FINDING_CODE.ORPHAN_PROJECT_DOC &&
    finding.subject !== null &&
    (finding.category ?? ORPHAN_CATEGORY.ORPHAN) === category)
  .map(finding => fileNodeId(finding.subject))

const missingIds = graph => graph.nodes
  .filter(node => node.exists === false)
  .map(node => node.id)

export const renderMermaid = graph => {
  const keys = keyIndex(graph.nodes)
  const groups = GROUPS.flatMap(([id, title]) => subgraph(
    id, title, graph.nodes.filter(node => groupOf(node) === id), keys,
  ))
  const edges = graph.edges.toSorted(compareEdges)
    .map(edge => edgeLine(edge, keys))
  return `${[
    'flowchart LR',
    ...groups,
    ...edges,
    ...STYLE,
    ...classLines(keys, orphanIds(graph, ORPHAN_CATEGORY.ORPHAN), 'orphan'),
    ...classLines(
      keys, orphanIds(graph, ORPHAN_CATEGORY.UNREACHED_IN_SET), 'unreached',
    ),
    ...classLines(keys, missingIds(graph), 'missing'),
  ].join('\n')}\n`
}
