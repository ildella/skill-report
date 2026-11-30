import {BACKTICKED, sentenceAt} from './refs-text.js'
import {REF_CONFIDENCE, makeSkillRef} from './refs-model.js'

const SKILL_PATH = /\/skills\/([^/\s`]+)\/SKILL\.md/g
const SKILL_TRIGGER = /\b(?:skills?|see|load|use|using|uses|together\s+with)\b/i
const SKILL_WORD = /\bskills?\b/i

export const skillNameRefs = (text, skillNames) =>
  text.matchAll(BACKTICKED).reduce((refs, match) => {
    const name = match[1].trim()
    if (!skillNames.has(name))
      return refs
    const sentence = sentenceAt(text, match.index)
    if (!SKILL_TRIGGER.test(sentence))
      return refs
    return [...refs,
      makeSkillRef({
        target: name,
        confidence: SKILL_WORD.test(sentence)
          ? REF_CONFIDENCE.EXPLICIT
          : REF_CONFIDENCE.HEURISTIC,
        evidence: match[0],
      })]
  }, [])

export const skillPathRefs = (text, skillNames) =>
  text.matchAll(SKILL_PATH).reduce((refs, match) =>
    skillNames.has(match[1])
      ? [...refs,
        makeSkillRef({
          target: match[1],
          confidence: REF_CONFIDENCE.HEURISTIC,
          evidence: match[0],
        })]
      : refs, [])
