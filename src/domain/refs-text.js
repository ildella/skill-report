export const BACKTICKED = /`([^`\n]+)`/g
export const PARENTHESIZED = /\(([^()]*)\)/g
const NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/i
const EXTENSION = /\.md$/gi
const SENTENCE_END = /[.!?]\s|\n\s*\n/
const SENTENCE_SEPARATOR = /[.!?]\s|\n\s*\n/g
const WORDS = /\W+/
const SPACES = /\s+/
const TRAILING_PUNCTUATION = '.,;:!?'
const QUALIFIERS = new Set(['present', 'available', 'exists'])

const NAME_STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'also',
  'at',
  'available',
  'etc',
  'exists',
  'for',
  'from',
  'if',
  'in',
  'load',
  'of',
  'on',
  'only',
  'or',
  'present',
  'read',
  'see',
  'skill',
  'skills',
  'the',
  'then',
  'to',
  'use',
  'when',
  'with',
])

export const trimPunctuation = text => {
  const trimmed = text.trim()
  const end = [...trimmed].findLastIndex(char =>
    !TRAILING_PUNCTUATION.includes(char))
  return trimmed.slice(0, end + 1)
}

export const sentenceAt = (text, index) => {
  const before = text.slice(0, index).matchAll(SENTENCE_SEPARATOR).toArray().at(-1)
  const from = before === undefined ? 0 : before.index + before[0].length
  const after = text.slice(index).search(SENTENCE_END)
  return text.slice(from, after === -1 ? text.length : index + after)
}

const conditionalAt = (words, anchor) => {
  const from = words.indexOf(anchor)
  return from !== -1 && words.slice(from).some(word =>
    ['exists', 'exist', 'present', 'available'].includes(word))
}

export const isConditional = (text, index) => {
  const words = sentenceAt(text, index).toLowerCase().split(WORDS)
  const anchor = words.includes('when') && !words.includes('if') ? 'when' : 'if'
  return conditionalAt(words, anchor)
}

const CONNECTORS = new Set(['if', 'when'])

const stripQualifier = raw => {
  const words = raw.trim().split(SPACES)
  const end = words.findLastIndex(word => !QUALIFIERS.has(word.toLowerCase()))
  const nameEnd = end > 0 && CONNECTORS.has(words[end].toLowerCase())
    ? end
    : end + 1
  return words.slice(0, nameEnd).join(' ')
}

export const normalizedName = raw => {
  const name = stripQualifier(raw).replaceAll(EXTENSION, '')
  return NAME.test(name) && !NAME_STOPWORDS.has(name.toLowerCase())
    ? name
    : null
}
