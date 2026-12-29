// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { DEFAULT_CARD_FIELDS, loadCardFields, saveCardFields, toggleCardField } from './cardFields'

afterEach(() => localStorage.clear())

it('keeps the chosen fields in the cards\' order, and nothing for the default', () => {
  const chosen = toggleCardField(toggleCardField(toggleCardField(DEFAULT_CARD_FIELDS, 'ratio'), 'category'), 'size')
  expect(chosen).toEqual(['dlspeed', 'upspeed', 'eta', 'num_seeds', 'category', 'ratio'])
  saveCardFields(chosen)
  expect(loadCardFields()).toEqual(chosen)
  saveCardFields(DEFAULT_CARD_FIELDS)
  expect(localStorage).toHaveLength(0)
})

it('allows none, and leaves out what it doesn\'t know', () => {
  saveCardFields([])
  expect(loadCardFields()).toEqual([])
  localStorage.setItem('qbminimal.cardFields', '["size","gone",3]')
  expect(loadCardFields()).toEqual(['size'])
  localStorage.setItem('qbminimal.cardFields', '{')
  expect(loadCardFields()).toEqual(DEFAULT_CARD_FIELDS)
})
