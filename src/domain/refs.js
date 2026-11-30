import {mergeRefs} from './refs-model.js'
import {
  backtickedPathRefs,
  explicitDocRefs,
  heuristicDocRefs,
  markdownLinkRefs,
} from './refs-paths.js'
import {skillNameRefs, skillPathRefs} from './refs-skills.js'

export {
  REF_BASE, REF_CONFIDENCE, REF_KIND, preferRef,
} from './refs-model.js'

export const extractSkillRefs = (text, skillNames = []) => {
  const installed = new Set(skillNames)
  return mergeRefs([
    ...explicitDocRefs(text),
    ...heuristicDocRefs(text),
    ...skillNameRefs(text, installed),
    ...skillPathRefs(text, installed),
  ])
}

export const extractDocRefs = (text, skillNames = []) => {
  const installed = new Set(skillNames)
  return mergeRefs([
    ...explicitDocRefs(text),
    ...markdownLinkRefs(text),
    ...backtickedPathRefs(text),
    ...skillNameRefs(text, installed),
    ...skillPathRefs(text, installed),
  ])
}
