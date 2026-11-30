import {NODE_KIND, compareStrings, skillNodeId} from './graph-model.js'
import {REF_CONFIDENCE, REF_KIND} from './refs-model.js'

const isSkillEdge = edge => edge.kind === REF_KIND.SKILL
const isExplicit = edge => edge.confidence === REF_CONFIDENCE.EXPLICIT

const adjacency = edges =>
  edges.reduce((index, edge) => {
    const outgoing = index.get(edge.from) ?? []
    return new Map(index).set(edge.from, [...outgoing, edge])
  }, new Map())

const expandSkills = (skills, outgoing, allowed) => {
  const next = [...skills].reduce((reached, id) =>
    (outgoing.get(id) ?? [])
      .filter(edge => isSkillEdge(edge) && allowed(edge) && !reached.has(edge.to))
      .reduce((set, edge) => new Set([...set, edge.to]), reached),
  skills)
  return next.size === skills.size ? next : expandSkills(next, outgoing, allowed)
}

const skillClosureOf = (skillIds, outgoing, allowed) =>
  expandSkills(new Set(skillIds), outgoing, allowed)

export const skillClosure = (skillIds, edges) =>
  skillClosureOf(skillIds, adjacency(edges), () => true)

const directFiles = (skills, outgoing, allowed) =>
  [...skills].flatMap(id =>
    (outgoing.get(id) ?? [])
      .filter(edge => !isSkillEdge(edge) && allowed(edge))
      .map(edge => edge.to))

const reachOfEntry = (entry, outgoing) => {
  const allSkills = skillClosureOf([entry.id], outgoing, () => true)
  const explicitSkills = skillClosureOf([entry.id], outgoing, isExplicit)
  const allFiles = directFiles(allSkills, outgoing, () => true)
  const explicitFiles = directFiles(explicitSkills, outgoing, isExplicit)
  return {
    name: entry.name,
    skills: allSkills,
    files: allFiles,
    explicit: new Set([...explicitSkills, ...explicitFiles]),
  }
}

const addAttribution = (index, nodeId, bucket, name) => {
  const entry = index.get(nodeId) ?? {explicit: [], heuristic: []}
  return new Map(index).set(nodeId, {
    ...entry,
    [bucket]: [...entry[bucket], name],
  })
}

const attributionOf = entries =>
  entries.reduce((index, entry) => {
    const ids = new Set([...entry.skills, ...entry.files]).values()
      .filter(id => id !== skillNodeId(entry.name))
      .toArray()
    return ids.reduce((next, id) =>
      addAttribution(
        next, id, entry.explicit.has(id) ? 'explicit' : 'heuristic', entry.name,
      ), index)
  }, new Map())

const plainAttribution = attribution =>
  Object.fromEntries(
    attribution.entries().toArray()
      .toSorted(([left], [right]) => compareStrings(left, right)),
  )

export const computeReach = ({nodes, edges, setNames}) => {
  const outgoing = adjacency(edges)
  const installed = new Set(nodes
    .filter(node => node.kind === NODE_KIND.SKILL)
    .map(node => node.name))
  const entries = [...new Set(setNames)]
    .filter(name => installed.has(name))
    .map(name => ({id: skillNodeId(name), name}))
    .map(entry => reachOfEntry(entry, outgoing))
  const reached = new Set(entries.flatMap(entry => [
    skillNodeId(entry.name), ...entry.skills, ...entry.files,
  ]))
  return {
    reached,
    reachedBy: plainAttribution(attributionOf(entries)),
  }
}

export const reachedByLabel = (index, id) => {
  const entry = index[id]
  if (entry === undefined)
    return '—'
  return [
    ...entry.explicit,
    ...entry.heuristic.map(name => `${name} (heuristic)`),
  ].join(', ')
}
