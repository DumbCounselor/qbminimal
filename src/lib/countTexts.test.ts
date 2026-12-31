import { afterEach, expect, it } from 'vitest'
import { setCatalogForTests } from '@/i18n'
import { countText } from './searchFilters'
import { peerPair } from './torrentState'

afterEach(() => setCatalogForTests({}, 'en'))

it('writes seeds and peers with the separators of the app\'s language', () => {
  setCatalogForTests({}, 'de')
  expect(peerPair(12, 12345)).toBe('12 (12.345)')
  expect(countText(12345)).toBe('12.345')
  expect(countText(-1)).toBe('-')
})
