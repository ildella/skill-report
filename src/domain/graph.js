import fs from 'node:fs'
import path from 'node:path'

import {scanSkills} from './scan.js'
import {
  REF_KIND, extractDocRefs, extractSkillRefs, preferRef,
}
  from './refs.js'
import {
  ORPHAN_CATEGORY,
  README_FILE,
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

const assembleGraph = ({projectDir, setNames, inventory}) => {
  const docs = loadProjectDocs(projectDir)
  const context = {projectDir, skillNames: inventory.map(skill => skill.name)}
  const byName = byNameOf(inventory)
  const collected = collectSkillEdges({
    startNames: setNames,
    byName,
    context,
    baseEdges: docs.flatMap(doc => docEdges(doc, context)),
  })
  const merged = mergeEdges(collected.edges)
  const skills = collected.names.map(name => byName.get(name))
  const nodes = buildNodes({
    projectDir, skills, setNames, docs, edges: merged,
  })
  const nodeIds = new Set(nodes.map(node => node.id))
  const edges = merged.filter(edge =>
    nodeIds.has(edge.from) && nodeIds.has(edge.to))
  const {reached, reachedBy} = computeReach({nodes, edges, setNames})
  return {docs, skills, nodes, edges, reached, reachedBy}
}

const orphanDocs = (docs, reached) => docs
  .filter(doc => doc.name !== README_FILE)
  .filter(doc => !reached.has(fileNodeId(doc.relative)))

const attributedSkills = (reachedBy, id, setNames) =>
  [...new Set([
    ...(reachedBy[id]?.explicit ?? []),
    ...(reachedBy[id]?.heuristic ?? []),
  ])]
    .filter(name => !setNames.includes(name))
    .toSorted(compareStrings)

const classifyOrphans = ({
  projectDir, setNames, inventory, docs, reached,
}) => {
  const orphans = orphanDocs(docs, reached)
  if (orphans.length === 0)
    return new Map()
  const full = assembleGraph({
    projectDir,
    setNames: inventory.map(skill => skill.name),
    inventory,
  })
  return new Map(orphans.map(doc => {
    const id = fileNodeId(doc.relative)
    if (!full.reached.has(id))
      return [doc.relative, {category: ORPHAN_CATEGORY.ORPHAN, skills: []}]
    return [doc.relative, {
      category: ORPHAN_CATEGORY.UNREACHED_IN_SET,
      skills: attributedSkills(full.reachedBy, id, setNames),
    }]
  }))
}

export function buildGraph ({
  projectDir, homeDir, setNames = [], inventory,
}) {
  const root = path.resolve(projectDir)
  const installed = inventory ?? scanSkills({projectDir: root, homeDir})
  const assembled = assembleGraph({
    projectDir: root, setNames, inventory: installed,
  })
  const orphanKinds = classifyOrphans({
    projectDir: root,
    setNames,
    inventory: installed,
    docs: assembled.docs,
    reached: assembled.reached,
  })
  return {
    projectDir: root,
    setNames,
    inventoryCount: installed.length,
    nodes: assembled.nodes,
    edges: assembled.edges,
    reached: [...assembled.reached].toSorted(compareStrings),
    reachedBy: assembled.reachedBy,
    findings: buildFindings({
      installed,
      parsedSkills: assembled.skills,
      setNames,
      docs: assembled.docs,
      nodes: assembled.nodes,
      edges: assembled.edges,
      reached: assembled.reached,
      orphanKinds,
    }),
  }
}
