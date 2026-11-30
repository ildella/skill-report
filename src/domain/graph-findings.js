import fs from 'node:fs'

import {headingSlugs} from './anchors.js'
import {REF_KIND} from './refs.js'
import {
  FINDING_CODE,
  NODE_KIND,
  ORPHAN_CATEGORY,
  README_FILE,
  SEVERITY,
  SEVERITY_ORDER,
  compareStrings,
  fileNodeId,
  finding,
} from './graph-model.js'

const kindOf = (orphanKinds, relative) => orphanKinds?.get(relative) ?? {
  category: ORPHAN_CATEGORY.ORPHAN,
  skills: [],
}

const outOfSetDetail = skills => skills.length === 0
  ? 'reached by installed skills outside the set'
  : `reached outside the set by: ${skills.join(', ')}`

const orphanMessage = (doc, kind) =>
  kind.category === ORPHAN_CATEGORY.UNREACHED_IN_SET
    ? `${doc.relative} is not referenced by any skill in the set ` +
      `(${outOfSetDetail(kind.skills)})`
    : `${doc.relative} is not referenced by any installed skill`

const orphanFindings = (docs, reached, orphanKinds) =>
  docs
    .filter(doc => doc.name !== README_FILE)
    .filter(doc => !reached.has(fileNodeId(doc.relative)))
    .map(doc => {
      const kind = kindOf(orphanKinds, doc.relative)
      return finding(
        SEVERITY.FATAL,
        FINDING_CODE.ORPHAN_PROJECT_DOC,
        doc.relative,
        orphanMessage(doc, kind),
        {category: kind.category},
      )
    })

const incomingSources = edges =>
  edges.reduce((index, edge) => {
    const sources = index.get(edge.to) ?? []
    return new Map(index).set(edge.to, [...sources, edge.from])
  }, new Map())

const beyondFirstHopTargets = (nodes, incoming, reached) =>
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

const beyondFirstHopFindings = ({nodes, edges, reached}) => {
  const incoming = incomingSources(edges)
  const targets = beyondFirstHopTargets(nodes, incoming, reached)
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
    FINDING_CODE.BEYOND_FIRST_HOP,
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

const MARKDOWN_TARGET = /\.(?:md|markdown)$/iu
const MAX_SLUGS = 8

const isMarkdownTarget = target => MARKDOWN_TARGET.test(target)

const anchorSource = (nodeById, id) => {
  const node = nodeById.get(id)
  if (node === undefined)
    return id
  return node.kind === NODE_KIND.SKILL ? `skill "${node.target}"` : node.target
}

const slugList = slugs => {
  if (slugs.length === 0)
    return 'no headings'
  const shown = slugs.slice(0, MAX_SLUGS)
  const extra = slugs.length - shown.length
  return extra === 0 ? shown.join(', ') : `${shown.join(', ')} (+${extra} more)`
}

const anchorFindings = (edges, nodeById) => {
  const cache = new Map()
  const slugsOf = node => {
    if (!cache.has(node.target))
      cache.set(node.target, headingSlugs(fs.readFileSync(node.path, 'utf8')))
    return cache.get(node.target)
  }
  const seen = new Set()
  return edges.flatMap(edge => {
    if (edge.kind === REF_KIND.SKILL)
      return []
    const node = nodeById.get(edge.to)
    if (node?.exists !== true || !isMarkdownTarget(node.target))
      return []
    return edge.fragments.flatMap(fragment => {
      const key = `${edge.from}|${edge.to}|${fragment}`
      const slugs = slugsOf(node)
      if (seen.has(key) || slugs.includes(fragment))
        return []
      seen.add(key)
      return [finding(
        severityFor(edge),
        FINDING_CODE.BROKEN_ANCHOR,
        `${node.target}#${fragment}`,
        `${anchorSource(nodeById, edge.from)} links to ` +
        `${node.target}#${fragment}, but that heading is missing ` +
        `(available: ${slugList(slugs)})`,
      )]
    })
  })
}

const frontmatterFindings = parsedSkills =>
  parsedSkills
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
  installed, parsedSkills, setNames, docs, nodes, edges, reached, orphanKinds,
}) => {
  const nodeById = new Map(nodes.map(node => [node.id, node]))
  return [
    ...orphanFindings(docs, reached, orphanKinds),
    ...beyondFirstHopFindings({nodes, edges, reached}),
    ...missingSetSkillFindings(setNames, installed),
    ...missingTargetFindings(edges, nodeById),
    ...anchorFindings(edges, nodeById),
    ...frontmatterFindings(parsedSkills),
  ].toSorted(compareFindings)
}
