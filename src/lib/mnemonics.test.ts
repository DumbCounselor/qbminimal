import { expect, it } from 'vitest'
import { pickLetters } from './mnemonics'

const letters = (names: string[], keys?: (string | undefined)[]) => pickLetters(names, keys).map((at, i) => (at < 0 ? '' : names[i][at].toLowerCase()))

it('takes an action\'s own key first, then the start of a word, then any free letter', () => {
  expect(letters(['Start', 'Stop', 'Force start', 'Speed limits'], ['S', 'P', 'F', 'E'])).toEqual(['s', 'p', 'f', 'e'])
  expect(letters(['Copy', 'Copy name', 'Copy', 'Cop'])).toEqual(['c', 'n', 'o', 'p'])
})

it('gives every letter once, and none to a name without a free one', () => {
  expect(letters(['A', 'A', '1 B'])).toEqual(['a', '', 'b'])
})

it('works in other scripts', () => {
  expect(letters(['Запустить', 'Остановить', 'Опции'])).toEqual(['з', 'о', 'п'])
})

it('leaves out letters that take more than one key', () => {
  expect(letters(['Étiquettes', '开始', '한국'])).toEqual(['t', '', ''])
})
