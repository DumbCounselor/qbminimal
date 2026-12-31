import { expect, it } from 'vitest'
import { pickedBy, pickLetters } from './mnemonics'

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

it('finds the item with a keyboard of another script, with Option, and by the action\'s own key', () => {
  const items = [{ letter: 'p', key: 'p' }, { letter: 's' }]
  expect(pickedBy(items, { key: 'P', code: 'KeyP' })).toBe(items[0])
  expect(pickedBy(items, { key: 'з', code: 'KeyP' })).toBe(items[0])
  expect(pickedBy(items, { key: 'π', code: 'KeyP' })).toBe(items[0])
  // The letter typed counts, not the key's place: A and Q change places on French keyboards.
  expect(pickedBy(items, { key: 'a', code: 'KeyS' })).toBeUndefined()
  const russian = [{ letter: 'о', key: 'p' }]
  expect(pickedBy(russian, { key: 'о', code: 'KeyJ' })).toBe(russian[0])
  expect(pickedBy(russian, { key: 'p', code: 'KeyP' })).toBe(russian[0])
})
