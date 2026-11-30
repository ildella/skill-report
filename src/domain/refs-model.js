export const REF_KIND = Object.freeze({
  DOC: 'doc',
  FILE: 'file',
  SKILL: 'skill',
})

export const REF_CONFIDENCE = Object.freeze({
  EXPLICIT: 'explicit',
  HEURISTIC: 'heuristic',
})

export const REF_BASE = Object.freeze({
  PROJECT: 'project',
  DOCUMENT: 'document',
})

export const makeDocRef = ({
  target, fragment, confidence, evidence, conditional,
}) => ({
  target,
  kind: REF_KIND.DOC,
  base: REF_BASE.PROJECT,
  confidence,
  evidence,
  conditional,
  ...fragment !== undefined && {fragment},
})

export const makeFileRef = ({
  target, base, fragment, confidence, evidence, conditional,
}) => ({
  target,
  kind: REF_KIND.FILE,
  base,
  confidence,
  evidence,
  conditional,
  ...fragment !== undefined && {fragment},
})

export const makeSkillRef = ({target, confidence, evidence}) => ({
  target,
  kind: REF_KIND.SKILL,
  confidence,
  evidence,
  conditional: false,
})

const sameRef = (left, right) =>
  left.kind === right.kind &&
  left.base === right.base &&
  left.target === right.target &&
  left.fragment === right.fragment

export const preferRef = (kept, candidate) => {
  const [primary, secondary] = candidate.confidence === REF_CONFIDENCE.EXPLICIT
    ? [candidate, kept]
    : [kept, candidate]
  return {
    ...primary,
    conditional: primary.conditional && secondary.conditional,
  }
}

export const mergeRefs = refs =>
  refs.reduce((merged, ref) => {
    const index = merged.findIndex(other => sameRef(other, ref))
    if (index === -1)
      return [...merged, ref]
    return merged.map((other, position) =>
      position === index ? preferRef(other, ref) : other)
  }, [])
