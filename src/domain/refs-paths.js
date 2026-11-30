import {
  BACKTICKED,
  PARENTHESIZED,
  isConditional,
  normalizedName,
  sentenceAt,
  trimPunctuation,
} from './refs-text.js'
import {
  REF_BASE,
  REF_CONFIDENCE,
  makeDocRef,
  makeFileRef,
} from './refs-model.js'

const AGENTS_PREFIX = '.agents/'
const SKILLS_PREFIX = 'skills/'

const AGENTS_PATH = /\.agents\/([A-Za-z0-9][\w./-]*)(?:#([\w.-]+))?/g
const AGENTS_DIRECTORY = /\.agents\/(?![A-Za-z0-9])/g
const LEGACY_SENTENCE = /\b(?:legacy|deprecated)\b|\bolder\s+setups?\b/i
const MARKDOWN_LINK = /\]\(/g
const FILE_TARGET = /^[\w./-]+\.[A-Za-z0-9]+$/u
const URL_SCHEME = /^[a-z][\w+.-]*:/i
const TARGET_SEPARATOR = /\s+/

const isDocumentPath = relative =>
  !relative.startsWith(SKILLS_PREFIX) && FILE_TARGET.test(relative)

const splitFragment = raw => {
  const [target, ...rest] = raw.split('#')
  const fragment = rest.join('#')
  return {target, fragment: fragment === '' ? undefined : fragment}
}

export const explicitDocRefs = text =>
  text.matchAll(AGENTS_PATH).reduce((refs, match) => {
    const token = trimPunctuation(match[0])
    const {target, fragment} = splitFragment(token)
    const relative = target.slice(AGENTS_PREFIX.length)
    if (!isDocumentPath(relative))
      return refs
    return [...refs,
      makeDocRef({
        target,
        fragment,
        confidence: REF_CONFIDENCE.EXPLICIT,
        evidence: token,
        conditional: isConditional(text, match.index),
      })]
  }, [])

const nameCandidate = (match, raw) => {
  const name = normalizedName(raw)
  return name === null ? null : {name, evidence: match[0]}
}

const parenthesizedNameRefs = sentence =>
  sentence.matchAll(PARENTHESIZED).flatMap(match =>
    match[1].split(',')
      .map(entry => nameCandidate(match, entry))
      .filter(candidate => candidate !== null))

const backtickedNameRefs = sentence =>
  sentence.matchAll(BACKTICKED)
    .map(match => nameCandidate(match, match[1]))
    .filter(candidate => candidate !== null)

const isLegacyMention = sentence => LEGACY_SENTENCE.test(sentence)

export const heuristicDocRefs = text =>
  text.matchAll(AGENTS_DIRECTORY).flatMap(match => {
    const sentence = sentenceAt(text, match.index)
    if (isLegacyMention(sentence))
      return []
    const conditional = isConditional(text, match.index)
    return [
      ...parenthesizedNameRefs(sentence),
      ...backtickedNameRefs(sentence),
    ].map(candidate => makeDocRef({
      target: `${AGENTS_PREFIX}${candidate.name}.md`,
      confidence: REF_CONFIDENCE.HEURISTIC,
      evidence: candidate.evidence,
      conditional,
    }))
  })

const cleanLinkTarget = raw => {
  const {target, fragment} = splitFragment(
    raw.replaceAll(/^<|>$/g, '').trim(),
  )
  const rejected = target === '' ||
    target.startsWith('/') ||
    URL_SCHEME.test(target) ||
    !FILE_TARGET.test(target)
  return rejected ? null : {target, fragment}
}

const linkAt = (text, closeIndex) => {
  const open = text.lastIndexOf('[', closeIndex)
  if (open === -1)
    return null
  const close = text.indexOf(')', closeIndex + 2)
  if (close === -1)
    return null
  return {
    raw: text.slice(closeIndex + 2, close),
    evidence: text.slice(open, close + 1),
    index: open,
  }
}

export const markdownLinkRefs = text =>
  text.matchAll(MARKDOWN_LINK).reduce((refs, match) => {
    const link = linkAt(text, match.index)
    if (link === null)
      return refs
    const cleaned = cleanLinkTarget(
      link.raw.trim().split(TARGET_SEPARATOR, 1)[0],
    )
    if (cleaned === null)
      return refs
    return [...refs,
      makeFileRef({
        target: cleaned.target,
        fragment: cleaned.fragment,
        base: REF_BASE.DOCUMENT,
        confidence: REF_CONFIDENCE.EXPLICIT,
        evidence: link.evidence,
        conditional: isConditional(text, link.index),
      })]
  }, [])

const isProjectPath = target =>
  target.includes('/') &&
  !target.startsWith(AGENTS_PREFIX) &&
  !target.startsWith('/') &&
  !target.startsWith('~')

const isPlainPath = target =>
  !target.startsWith('#') &&
  !URL_SCHEME.test(target) &&
  FILE_TARGET.test(target)

export const backtickedPathRefs = text =>
  text.matchAll(BACKTICKED).reduce((refs, match) => {
    const {target, fragment} = splitFragment(trimPunctuation(match[1]))
    if (!isProjectPath(target) || !isPlainPath(target))
      return refs
    return [...refs,
      makeFileRef({
        target,
        fragment,
        base: REF_BASE.PROJECT,
        confidence: REF_CONFIDENCE.EXPLICIT,
        evidence: match[0],
        conditional: isConditional(text, match.index),
      })]
  }, [])
