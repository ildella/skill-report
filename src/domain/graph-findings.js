import {REF_KIND} from './refs.js'
import {
  FINDING_CODE,
  NODE_KIND,
  README_FILE,
  SEVERITY,
  SEVERITY_ORDER,
  compareStrings,
  fileNodeId,
  finding,
} from './graph-model.js'

const orphanFindings = (docs, reached) =>
  docs
    .filter(doc => doc.name !== README_FILE)
    .filter(doc => !reached.has(fileNodeId(doc.relative)))
    .map(doc => finding(
      SEVERITY.FATAL,
      FINDING_CODE.ORPHAN_DOC,
      doc.relative,
      `${doc.relative} is not referenced by any skill in the set`,
    ))

const incomingSources = edges =>
  edges.reduce((index, edge) => {
    const sources = index.get(edge.to) ?? []
    return new Map(index).set(edge.to, [...sources, edge.from])
  }, new Map())

const unreachableTargets = (nodes, incoming, reached) =>
  nodes.filter(node =>
    node.kind === NODE_KIND.FILE &&
    node.exists === true &&
    !reached.has(node.id) &&
    incoming.has(node.id))

const sourceLabels = (targets, incoming, nodeById) => [
  ...new Set(targets.flatMap(node =>
    incoming.get(node.id)
      .map(id => nodeById.get(id)?.target)
      .filter(target => target !== undefined))),
].toSorted(compareStrings)

const unreachableFileFindings = ({nodes, edges, reached}) => {
  const incoming = incomingSources(edges)
  const targets = unreachableTargets(nodes, incoming, reached)
  if (targets.length === 0)
    return []
  const nodeById = new Map(nodes.map(node => [node.id, node]))
  const files = targets.map(node => node.target).toSorted(compareStrings)
  const sources = sourceLabels(targets, incoming, nodeById)
  const noun = files.length === 1 ? 'file' : 'files'
  const from = sources.length === 0
    ? ''
    : ` — referenced by ${sources.join(', ')}`
  return [finding(
    SEVERITY.INFO,
    FINDING_CODE.UNREACHABLE_FILE,
    null,
    `${files.length} ${noun} beyond the first reach level ` +
    `(not traversed by design): ${files.join(', ')}${from}`,
  )]
}

const missingSetSkillFindings = (setNames, installed) =>
  setNames
    .filter(name => installed.every(skill => skill.name !== name))
    .map(name => finding(
      SEVERITY.FATAL,
      FINDING_CODE.SET_SKILL_MISSING,
      name,
      `Skill "${name}" is in the set but not installed`,
    ))

const severityFor = edge =>
  edge.conditional ? SEVERITY.INFO : SEVERITY.WARNING

const mergeSeverity = (kept, severity) =>
  kept === SEVERITY.WARNING ? kept : severity

const missingTargetSeverities = (edges, nodeById) =>
  edges.reduce((severities, edge) => {
    const missing = edge.kind !== REF_KIND.SKILL &&
      nodeById.get(edge.to)?.exists === false
    if (!missing)
      return severities
    return new Map(severities).set(
      edge.to,
      mergeSeverity(severities.get(edge.to), severityFor(edge)),
    )
  }, new Map())

const missingTargetFindings = (edges, nodeById) =>
  missingTargetSeverities(edges, nodeById).entries()
    .map(([id, severity]) => {
      const target = nodeById.get(id).target
      const qualifier = severity === SEVERITY.INFO
        ? ' (conditional reference)'
        : ''
      return finding(
        severity,
        FINDING_CODE.MISSING_DOC_TARGET,
        target,
        `${target} is referenced but does not exist in the project${qualifier}`,
      )
    })
    .toArray()

const frontmatterFindings = installed =>
  installed
    .filter(skill => skill.frontmatterError !== undefined)
    .map(skill => {
      const summary = skill.frontmatterError.split('\n', 1)[0]
      return finding(
        SEVERITY.WARNING,
        FINDING_CODE.FRONTMATTER_ERROR,
        skill.name,
        `Skill "${skill.name}" has invalid frontmatter: ${summary}`,
      )
    })

const compareFindings = (left, right) =>
  compareStrings(
    `${SEVERITY_ORDER[left.severity]}:${left.code}:${left.subject ?? ''}`,
    `${SEVERITY_ORDER[right.severity]}:${right.code}:${right.subject ?? ''}`,
  )

export const buildFindings = ({
  installed, setNames, docs, nodes, edges, reached,
}) => {
  const nodeById = new Map(nodes.map(node => [node.id, node]))
  return [
    ...orphanFindings(docs, reached),
    ...unreachableFileFindings({nodes, edges, reached}),
    ...missingSetSkillFindings(setNames, installed),
    ...missingTargetFindings(edges, nodeById),
    ...frontmatterFindings(installed),
  ].toSorted(compareFindings)
}
