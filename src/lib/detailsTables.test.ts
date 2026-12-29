// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'
import { DETAILS_TABLES_KEY, loadDetailsTable, saveDetailsTable } from './detailsTables'

const FIELDS = ['ip', 'client'] as const
beforeEach(() => localStorage.clear())

it('keeps each list\'s order and widths, and nothing once all are back to the default', () => {
  saveDetailsTable<'ip' | 'client'>('peers', { sort: { field: 'ip', descending: true }, widths: { client: 90 } })
  saveDetailsTable('trackers', { sort: { field: 'url', descending: false }, widths: {} })
  expect(loadDetailsTable('peers', FIELDS)).toEqual({ sort: { field: 'ip', descending: true }, widths: { client: 90 } })
  saveDetailsTable('peers', { sort: null, widths: {} })
  saveDetailsTable('trackers', { sort: null, widths: {} })
  expect(localStorage.getItem(DETAILS_TABLES_KEY)).toBeNull()
})

it('drops what it can\'t read', () => {
  localStorage.setItem(DETAILS_TABLES_KEY, JSON.stringify({ peers: { sort: { field: 'gone' }, widths: { ip: 'wide', client: 3 } } }))
  expect(loadDetailsTable('peers', FIELDS)).toEqual({ sort: null, widths: { client: 40 } })
  localStorage.setItem(DETAILS_TABLES_KEY, '[')
  expect(loadDetailsTable('peers', FIELDS)).toEqual({ sort: null, widths: {} })
})
