import {writeFileSync} from 'node:fs'

export const writeTextFile = (target, text) => {
  writeFileSync(target, text)
  return target
}
