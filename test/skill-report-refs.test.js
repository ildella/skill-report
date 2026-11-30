import {expect, test} from 'vitest'

import {
  REF_BASE,
  REF_CONFIDENCE,
  REF_KIND,
  extractDocRefs,
  extractSkillRefs,
} from '../src/domain/index.js'

const summaries = refs =>
  refs.map(({
    target, kind, base, confidence,
  }) =>
    ({
      target,
      kind,
      base,
      confidence,
    }))

test('extractSkillRefs reads explicit .agents paths, never skill paths', () => {
  const text = [
    'Read `.agents/coder.md` before coding.',
    'Local skill: `.agents/skills/local/SKILL.md`.',
    'Directory: `.agents/` and `.agents/context/`.',
  ].join('\n\n')

  expect(extractSkillRefs(text, [])).toEqual([{
    target: '.agents/coder.md',
    kind: REF_KIND.DOC,
    base: REF_BASE.PROJECT,
    confidence: REF_CONFIDENCE.EXPLICIT,
    evidence: '.agents/coder.md',
    conditional: false,
  }])
})

test('the review-code-quality sentence yields four heuristic doc refs', () => {
  const text = [
    'Read the project\'s written conventions in `.agents/` (coder, refactoring,',
    'architecture, software-design when present) and enforce them: they are',
    'decisions already made, not preferences to re-litigate.',
  ].join('\n')

  const refs = extractSkillRefs(text, [])

  expect(summaries(refs)).toEqual([
    {
      target: '.agents/coder.md',
      kind: REF_KIND.DOC,
      base: REF_BASE.PROJECT,
      confidence: REF_CONFIDENCE.HEURISTIC,
    },
    {
      target: '.agents/refactoring.md',
      kind: REF_KIND.DOC,
      base: REF_BASE.PROJECT,
      confidence: REF_CONFIDENCE.HEURISTIC,
    },
    {
      target: '.agents/architecture.md',
      kind: REF_KIND.DOC,
      base: REF_BASE.PROJECT,
      confidence: REF_CONFIDENCE.HEURISTIC,
    },
    {
      target: '.agents/software-design.md',
      kind: REF_KIND.DOC,
      base: REF_BASE.PROJECT,
      confidence: REF_CONFIDENCE.HEURISTIC,
    },
  ])
  expect(refs.every(ref => ref.conditional)).toBe(true)
})

test('extractSkillRefs validates backticked names against the inventory', () => {
  const text = [
    'Use the `software-design`, `code-quality-smells` and `tests-smells` skills.',
    'Read the card together with `worktree` for the process.',
    'Then see `not-installed` if you need it.',
  ].join('\n')
  const installed = [
    'software-design',
    'code-quality-smells',
    'tests-smells',
    'worktree',
  ]

  expect(summaries(extractSkillRefs(text, installed))).toEqual([
    {
      target: 'software-design',
      kind: REF_KIND.SKILL,
      base: undefined,
      confidence: REF_CONFIDENCE.EXPLICIT,
    },
    {
      target: 'code-quality-smells',
      kind: REF_KIND.SKILL,
      base: undefined,
      confidence: REF_CONFIDENCE.EXPLICIT,
    },
    {
      target: 'tests-smells',
      kind: REF_KIND.SKILL,
      base: undefined,
      confidence: REF_CONFIDENCE.EXPLICIT,
    },
    {
      target: 'worktree',
      kind: REF_KIND.SKILL,
      base: undefined,
      confidence: REF_CONFIDENCE.HEURISTIC,
    },
  ])
})

test('a sentence saying "if exists" marks its refs conditional', () => {
  const text = [
    'Read `.agents/coder.md` if exists.',
    '',
    'Read `.agents/worktree.md`.',
  ].join('\n')

  const refs = extractSkillRefs(text, [])

  expect(refs.map(ref => ref.target))
    .toEqual(['.agents/coder.md', '.agents/worktree.md'])
  expect(refs.map(ref => ref.conditional)).toEqual([true, false])
})

test('a heuristic doc name keeps the name when it carries a qualifier', () => {
  const text = [
    'Conventions live in `.agents/` (rework exists).',
    'Read `.agents/` (coder present).',
    'Check `.agents/` (qa available).',
    'Load `.agents/` (worktree when present).',
    'Ignore `.agents/` (present).',
  ].join('\n')

  expect(extractSkillRefs(text, []).map(ref => ref.target)).toEqual([
    '.agents/rework.md',
    '.agents/coder.md',
    '.agents/qa.md',
    '.agents/worktree.md',
  ])
})

test('refs keep the fragment beside the target path', () => {
  const text = [
    'See [Setup](../docs/guide.md#setup).',
    'Read `.agents/rules.md#rules` and `docs/x.md#part`.',
  ].join('\n')

  expect(extractDocRefs(text, []).map(({target, fragment}) => ({
    target, fragment,
  }))).toEqual([
    {target: '.agents/rules.md', fragment: 'rules'},
    {target: '../docs/guide.md', fragment: 'setup'},
    {target: 'docs/x.md', fragment: 'part'},
  ])
  expect(extractSkillRefs(text, []).map(({target, fragment}) => ({
    target, fragment,
  }))).toEqual([{target: '.agents/rules.md', fragment: 'rules'}])
})

test('extractDocRefs reads markdown links and backticked repo paths', () => {
  const text = [
    'Check the [Architecture](../docs/coding/architecture.md).',
    'Conventions live in `docs/coding/testing.md` and',
    '`quality/eslint/eslint.config.base.js`.',
    'Skip [site](https://example.com/x.md) and [top](#facts).',
    'Also `https://example.com/y.md`.',
  ].join('\n\n')

  expect(summaries(extractDocRefs(text, []))).toEqual([
    {
      target: '../docs/coding/architecture.md',
      kind: REF_KIND.FILE,
      base: REF_BASE.DOCUMENT,
      confidence: REF_CONFIDENCE.EXPLICIT,
    },
    {
      target: 'docs/coding/testing.md',
      kind: REF_KIND.FILE,
      base: REF_BASE.PROJECT,
      confidence: REF_CONFIDENCE.EXPLICIT,
    },
    {
      target: 'quality/eslint/eslint.config.base.js',
      kind: REF_KIND.FILE,
      base: REF_BASE.PROJECT,
      confidence: REF_CONFIDENCE.EXPLICIT,
    },
  ])
})
