import fs from 'node:fs'
import path from 'node:path'

import {scanSkills} from './scan.js'
import {
  REF_KIND, extractDocRefs, extractSkillRefs, preferRef,
}
  from './refs.js'
import {
  compareStrings,
  fileNodeId,
  skillNodeId,
} from './graph-model.js'
import {buildNodes, loadProjectDocs, resolveTarget} from './graph-nodes.js'
import {buildFindings} from './graph-findings.js'
import {computeReach} from './reach.js'

export {
  FINDING_CODE, NODE_KIND, SEVERITY,
} from './graph-model.js'

const toEdge = (from, ref, context) => {
  if (ref.kind === REF_KIND.SKILL)
    return {
      from,
      to: skillNodeId(ref.target),
      kind: ref.kind,
      confidence: ref.confidence,
      evidence: ref.evidence,
      conditional: ref.conditional,
    }
  const target = resolveTarget(ref, context)
  if (target === null)
    return null
  return {
    from,
    to: fileNodeId(target),
    kind: ref.kind,
    confidence: ref.confidence,
    evidence: ref.evidence,
    conditional: ref.conditional,
  }
}

const refEdges = (from, refs, context) =>
  refs.reduce((edges, ref) => {
    const edge = toEdge(from, ref, context)
    return edge === null ? edges : [...edges, edge]
  }, [])

const skillEdges = (skill, context) =>
  refEdges(
    skillNodeId(skill.name),
    extractSkillRefs(fs.readFileSync(skill.path, 'utf8'), context.skillNames),
    {...context, sourcePath: skill.path},
  )

const docEdges = (doc, context) =>
  refEdges(
    fileNodeId(doc.relative),
    extractDocRefs(doc.text, context.skillNames),
    {...context, sourcePath: doc.absolute},
  )

const mergeEdges = edges =>
  edges.reduce((merged, edge) => {
    const index = merged.findIndex(other =>
      other.from === edge.from && other.to === edge.to)
    if (index === -1)
      return [...merged, edge]
    return merged.map((other, position) =>
      position === index ? preferRef(other, edge) : other)
  }, [])

export function buildGraph ({
  projectDir, homeDir, setNames = [], inventory,
}) {
  const root = path.resolve(projectDir)
  const installed = inventory ?? scanSkills({projectDir: root, homeDir})
  const docs = loadProjectDocs(root)
  const context = {projectDir: root, skillNames: installed.map(skill => skill.name)}
  const edges = mergeEdges([
    ...installed.flatMap(skill => skillEdges(skill, context)),
    ...docs.flatMap(doc => docEdges(doc, context)),
  ])
  const nodes = buildNodes({
    projectDir: root, installed, setNames, docs, edges,
  })
  const {reached, reachedBy} = computeReach({nodes, edges, setNames})
  return {
    projectDir: root,
    setNames,
    nodes,
    edges,
    reached: [...reached].toSorted(compareStrings),
    reachedBy,
    findings: buildFindings({
      installed, setNames, docs, nodes, edges, reached,
    }),
  }
}
