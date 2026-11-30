import {expect, test} from 'vitest'

import {extractSkillRefs} from '../src/domain/index.js'

test('a legacy filename sentence does not invent an .agents doc ref', () => {
  const text = [
    'The document is stored at `.agents/product-marketing.md`.',
    '',
    'First, check if `.agents/product-marketing.md` already exists. Also check ' +
    '`.claude/product-marketing.md` and the legacy filename ' +
    '`product-marketing-context.md` (in either `.agents/` or `.claude/`) for ' +
    'older setups — if found anywhere other than `.agents/product-marketing.md`, ' +
    'offer to move it to the canonical location.',
  ].join('\n')

  const targets = extractSkillRefs(text, []).map(ref => ref.target)

  expect(targets).toContain('.agents/product-marketing.md')
  expect(targets).not.toContain('.agents/product-marketing-context.md')
})
