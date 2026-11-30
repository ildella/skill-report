const ATX_HEADING = /^ {0,3}(#{1,6})(?:\s+(.*?))?\s*$/u
const CLOSING_HASHES = /\s+#+\s*$/u
const CUSTOM_ANCHOR = /\s*\{#([\w-]+)\}\s*$/u
const PUNCTUATION = /[^\p{L}\p{N}\s_-]/gu
const WHITESPACE = /\s+/gu

export const slugify = text => text
  .trim()
  .toLowerCase()
  .replaceAll(PUNCTUATION, '')
  .replaceAll(WHITESPACE, '-')

const headingOf = line => {
  const match = ATX_HEADING.exec(line)
  if (match === null)
    return null
  const raw = (match[2] ?? '').replace(CLOSING_HASHES, '')
  const custom = CUSTOM_ANCHOR.exec(raw)
  return {
    text: custom === null ? raw : raw.slice(0, custom.index),
    custom: custom?.[1],
  }
}

const uniqueSlug = (counts, slug) => {
  const count = counts.get(slug) ?? 0
  counts.set(slug, count + 1)
  return count === 0 ? slug : `${slug}-${count}`
}

export const headingSlugs = text => {
  const counts = new Map()
  return text.split('\n').flatMap(line => {
    const heading = headingOf(line)
    if (heading === null)
      return []
    const slug = uniqueSlug(counts, slugify(heading.text))
    if (heading.custom === undefined)
      return slug === '' ? [] : [slug]
    return slug === '' ? [heading.custom] : [slug, heading.custom]
  })
}

export const hasHeadingSlug = (text, fragment) =>
  headingSlugs(text).includes(fragment)
