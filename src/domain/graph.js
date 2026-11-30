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
  skillNameOf,
  skillNodeId,
} from './graph-model.js'
import {buildNodes, loadProjectDocs, resolveTarget} from './graph-nodes.js'
import {buildFindings} from './graph-findings.js'
import {computeReach, skillClosure} from './reach.js'

export {
  FINDING_CODE, NODE_KIND, SEVERITY,
} from './graph-model.js'

const fragmentsOf = ref => ref.fragment === undefined ? [] : [ref.fragment]

const toEdge = (from, ref, context) => {
  if (ref.kind === REF_KIND.SKILL)
    return {
      from,
      to: skillNodeId(ref.target),
      kind: ref.kind,
      confidence: ref.confidence,
      evidence: ref.evidence,
      conditional: ref.conditional,
      fragments: [],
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
    fragments: fragmentsOf(ref),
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
    return merged.map((other, position) => position === index
      ? {
        ...preferRef(other, edge),
        fragments: [...new Set([...other.fragments, ...edge.fragments])],
      }
      : other)
  }, [])

const byNameOf = installed =>
  new Map(installed.map(skill => [skill.name, skill]))

const skillEdgesOf = (name, byName, context) => {
  const skill = byName.get(name)
  return skill === undefined ? [] : skillEdges(skill, context)
}

const collectSkillEdges = ({
  startNames, byName, context, baseEdges,
}) => {
  const parsed = new Set()
  const parse = names => names
    .filter(name => !parsed.has(name) && byName.has(name))
    .reduce((edges, name) => {
      parsed.add(name)
      return [...edges, ...skillEdgesOf(name, byName, context)]
    }, [])
  const expand = (names, edges) => {
    const nextEdges = [...edges, ...parse(names)]
    const nextNames = [...skillClosure(
      [...parsed].map(skillNodeId), nextEdges,
    )]
      .map(skillNameOf)
      .filter(name => !parsed.has(name))
    return nextNames.length === 0
      ? {edges: nextEdges, names: [...parsed]}
      : expand(nextNames, nextEdges)
  }
  return expand(startNames, baseEdges)
}

export const focusGraph = graph => {
  const reached = new Set(graph.reached)
  const nodes = graph.nodes.filter(node => reached.has(node.id))
  const nodeIds = new Set(nodes.map(node => node.id))
  const edges = graph.edges.filter(edge =>
    nodeIds.has(edge.from) && nodeIds.has(edge.to))
  return {...graph, nodes, edges}
}

export function buildGraph ({
  projectDir, homeDir, setNames = [], inventory,
}) {
  const root = path.resolve(projectDir)
  const installed = inventory ?? scanSkills({projectDir: root, homeDir})
  const docs = loadProjectDocs(root)
  const context = {projectDir: root, skillNames: installed.map(skill => skill.name)}
  const byName = byNameOf(installed)
  const collected = collectSkillEdges({
    startNames: setNames,
    byName,
    context,
    baseEdges: docs.flatMap(doc => docEdges(doc, context)),
  })
  const merged = mergeEdges(collected.edges)
  const skills = collected.names.map(name => byName.get(name))
  const nodes = buildNodes({
    projectDir: root, skills, setNames, docs, edges: merged,
  })
  const nodeIds = new Set(nodes.map(node => node.id))
  const edges = merged.filter(edge =>
    nodeIds.has(edge.from) && nodeIds.has(edge.to))
  const {reached, reachedBy} = computeReach({nodes, edges, setNames})
  return {
    projectDir: root,
    setNames,
    inventoryCount: installed.length,
    nodes,
    edges,
    reached: [...reached].toSorted(compareStrings),
    reachedBy,
    findings: buildFindings({
      installed, parsedSkills: skills, setNames, docs, nodes, edges, reached,
    }),
  }
}
