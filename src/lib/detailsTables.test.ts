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

it('keeps the columns left out, also none', () => {
  saveDetailsTable<'ip' | 'client'>('peers', { sort: null, widths: {}, hidden: [] })
  expect(loadDetailsTable('peers', FIELDS).hidden).toEqual([])
  localStorage.setItem(DETAILS_TABLES_KEY, JSON.stringify({ peers: { hidden: ['client', 'gone'] } }))
  expect(loadDetailsTable('peers', FIELDS).hidden).toEqual(['client'])
})

it('drops what it can\'t read', () => {
  localStorage.setItem(DETAILS_TABLES_KEY, JSON.stringify({ peers: { sort: { field: 'gone' }, widths: { ip: 'wide', client: 3 } } }))
  expect(loadDetailsTable('peers', FIELDS)).toEqual({ sort: null, widths: { client: 40 } })
  localStorage.setItem(DETAILS_TABLES_KEY, '[')
  expect(loadDetailsTable('peers', FIELDS)).toEqual({ sort: null, widths: {} })
})

it('keeps a changed order, with columns added since at the end and unknown ones left out', () => {
  localStorage.setItem(DETAILS_TABLES_KEY, JSON.stringify({ files: { order: ['size', 'gone', 'name'] } }))
  expect(loadDetailsTable('files', ['name', 'size', 'priority']).order).toEqual(['size', 'name', 'priority'])
  expect(loadDetailsTable('other', ['name']).order).toBeUndefined()
})
