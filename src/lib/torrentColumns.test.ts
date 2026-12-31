import { describe, expect, it } from 'vitest'
import { COLUMN_IDS, DEFAULT_COLUMN_LAYOUT, TORRENT_FILTER_COLUMNS, firstDirection, sortTorrents, effectiveRatioLimit, moveColumn, ratioLimitShown, parseColumnLayout, resizeColumn, toggleColumn, trackerHost, visibleColumns, type ColumnId } from './torrentColumns'
import type { Torrent } from '@/types'

describe('column layout', () => {
  it('starts with the default columns', () => {
    expect(parseColumnLayout(null)).toEqual(DEFAULT_COLUMN_LAYOUT)
    expect(visibleColumns(DEFAULT_COLUMN_LAYOUT).slice(0, 2).map(def => def.id)).toEqual(['priority', 'name'])
    const ids = visibleColumns(DEFAULT_COLUMN_LAYOUT).map(def => def.id)
    expect(ids[ids.indexOf('ratio') + 1]).toBe('popularity')
  })

  it('keeps a saved layout and adds columns it did not know about next to their neighbours, with their default visibility', () => {
    const layout = parseColumnLayout(JSON.stringify({ version: 2, order: ['ratio', 'name', 'bogus'], hidden: ['size', 'name'], widths: { name: 5, ratio: 90, bogus: 3 } }))
    expect(layout.order.slice(0, 3)).toEqual(['priority', 'ratio', 'popularity'])
    expect(layout.order).toHaveLength(COLUMN_IDS.length)
    expect(layout.hidden).toContain('size')
    expect(layout.hidden).toContain('tags')
    expect(layout.hidden).not.toContain('name')
    expect(layout.hidden).not.toContain('progress')
    expect(layout.widths).toEqual({ name: 32, ratio: 90 })
  })

  it('brings the # column to the front, shown, in layouts saved before it led', () => {
    const order = COLUMN_IDS.filter(id => id !== 'priority' && id !== 'popularity')
    const layout = parseColumnLayout(JSON.stringify({ order: [...order.slice(0, 20), 'priority', ...order.slice(20)], hidden: ['priority', 'tags'], widths: {} }))
    expect(layout.order.slice(0, 2)).toEqual(['priority', 'name'])
    expect(layout.order[layout.order.indexOf('ratio') + 1]).toBe('popularity')
    expect(layout.hidden).toEqual(['tags'])
  })

  it('falls back to defaults for broken data', () => {
    expect(parseColumnLayout('{')).toEqual(DEFAULT_COLUMN_LAYOUT)
  })

  it('hides and shows columns, but never the name', () => {
    expect(toggleColumn(DEFAULT_COLUMN_LAYOUT, 'size').hidden).toContain('size')
    expect(toggleColumn(DEFAULT_COLUMN_LAYOUT, 'tags').hidden).not.toContain('tags')
    expect(toggleColumn(DEFAULT_COLUMN_LAYOUT, 'name')).toBe(DEFAULT_COLUMN_LAYOUT)
  })

  it('moves a column to where it is dragged', () => {
    expect(moveColumn(DEFAULT_COLUMN_LAYOUT, 'ratio', 'name').order.slice(0, 3)).toEqual(['priority', 'ratio', 'name'])
    expect(moveColumn(DEFAULT_COLUMN_LAYOUT, 'ratio', 'ratio')).toBe(DEFAULT_COLUMN_LAYOUT)
  })

  it('keeps a narrow width picked by hand, down to the filter button', () => {
    expect(parseColumnLayout(JSON.stringify({ version: 2, order: [...COLUMN_IDS], hidden: [], widths: { added_on: 60, name: 3 } })).widths).toEqual({ added_on: 60, name: 32 })
  })

  it('keeps widths within limits', () => {
    expect(resizeColumn(DEFAULT_COLUMN_LAYOUT, 'size', 10).widths.size).toBe(32)
    expect(resizeColumn(DEFAULT_COLUMN_LAYOUT, 'size', 5000).widths.size).toBe(1200)
  })
})

describe('sorting', () => {
  // Which of the two comes first: below 0 for the first, above for the second.
  const compareTorrents = (a: Torrent, b: Torrent, id: ColumnId) => (sortTorrents([b, a], id, 'asc')[0] === a ? -1 : 1)
  const t = (fields: Partial<Torrent>) => ({ name: 'a', eta: 0, priority: 0, ...fields }) as Torrent

  it('sorts numbers by value', () => {
    expect(compareTorrents(t({ ratio: 2 }), t({ ratio: 0.5 }), 'ratio')).toBeGreaterThan(0)
  })

  it('puts unknown ETAs and queue positions last', () => {
    expect(compareTorrents(t({ eta: 8640000 }), t({ eta: 60 }), 'eta')).toBeGreaterThan(0)
    expect(compareTorrents(t({ priority: -1 }), t({ priority: 3 }), 'priority')).toBeGreaterThan(0)
  })

  it('puts unlimited speeds after every limit', () => {
    expect(compareTorrents(t({ dl_limit: 0 }), t({ dl_limit: 1024 }), 'dl_limit')).toBeGreaterThan(0)
    expect(compareTorrents(t({ up_limit: -1 }), t({ up_limit: 1024 }), 'up_limit')).toBeGreaterThan(0)
  })

  it('ranks an infinite ratio (-1) highest, and only a lower bound finds it', () => {
    expect(compareTorrents(t({ ratio: -1 }), t({ ratio: 40 }), 'ratio')).toBeGreaterThan(0)
    expect(TORRENT_FILTER_COLUMNS.find(col => col.id === 'ratio')!.value(t({ ratio: -1 }))).toBe(Infinity)
  })

  it('does not take a torrent still waiting for its details as public', () => {
    // qBittorrent sends null until a magnet link's details arrive.
    expect(compareTorrents(t({ private: null }), t({ private: false }), 'private')).toBeLessThan(0)
    const column = TORRENT_FILTER_COLUMNS.find(({ id }) => id === 'private')!
    expect([null, undefined, false, true].map(value => column.value(t({ private: value })))).toEqual(['', '', 'no', 'yes'])
  })

  it('ranks infinite popularity highest and unknown lowest', () => {
    expect(compareTorrents(t({ popularity: -1 }), t({ popularity: 40 }), 'popularity')).toBeGreaterThan(0)
    expect(compareTorrents(t({}), t({ popularity: 0 }), 'popularity')).toBeLessThan(0)
  })

  it('resolves, sorts, and filters ratio limits', () => {
    expect(effectiveRatioLimit(t({ ratio_limit: -2, max_ratio: 1.5 }))).toBe(1.5)
    expect(effectiveRatioLimit(t({ ratio_limit: -1 }))).toBe(-1)
    expect(effectiveRatioLimit(t({ ratio_limit: -2 }))).toBeUndefined()

    expect(compareTorrents(t({ max_ratio: 2 }), t({ max_ratio: 1 }), 'ratio_limit')).toBeGreaterThan(0)
    expect(compareTorrents(t({ max_ratio: -1 }), t({ max_ratio: 10 }), 'ratio_limit')).toBeGreaterThan(0)
    expect(compareTorrents(t({ ratio_limit: -2 }), t({ max_ratio: 0 }), 'ratio_limit')).toBeLessThan(0)

    const filter = TORRENT_FILTER_COLUMNS.find(col => col.id === 'ratio_limit')!
    expect(filter.kind).toBe('number')
    expect(filter.value(t({ max_ratio: 1.5 }))).toBe(1.5)
    expect(filter.value(t({ max_ratio: -1 }))).toBe(Infinity)
    expect(filter.value(t({ ratio_limit: -2 }))).toBeNaN()
  })

  it('shows a ratio limit and whether it comes from the global setting', () => {
    expect(ratioLimitShown(t({ ratio_limit: -2, max_ratio: 1.5 }))).toEqual({ text: '1.50', inherited: true })
    expect(ratioLimitShown(t({ ratio_limit: 2, max_ratio: 2 }))).toEqual({ text: '2.00', inherited: false })
    expect(ratioLimitShown(t({ ratio_limit: -1, max_ratio: -1 }))).toEqual({ text: '∞', inherited: false })
    expect(ratioLimitShown(t({ ratio_limit: -2 }))).toEqual({ text: 'Default', inherited: true })
    expect(ratioLimitShown(t({ ratio_limit: -3 }))).toBeNull()
  })

  it('shows trackers by host', () => {
    expect(trackerHost('https://tracker.example.org:443/announce')).toBe('tracker.example.org')
    expect(trackerHost('')).toBe('')
  })
})

// The order is qui's: internal/qbittorrent/torrent_sort.go there.
describe('sorting the list', () => {
  const t = (hash: string, fields: Partial<Torrent> = {}) => ({ hash, name: hash, state: 'uploading', added_on: 100000, ...fields }) as Torrent
  const sorted = (list: Torrent[], id: ColumnId, direction: 'asc' | 'desc') => sortTorrents(list, id, direction).map(torrent => torrent.hash).join(' ')
  const both = (list: Torrent[], id: ColumnId) => [sorted(list, id, 'asc'), sorted(list, id, 'desc')]

  it('orders equal values by hash, turned around with the rest', () => {
    expect(both([t('c', { size: 1 }), t('a', { size: 2 }), t('b', { size: 1 })], 'size')).toEqual(['b c a', 'a c b'])
  })
  it('orders names without minding capitals, letter by letter', () => {
    expect(both([t('1', { name: 'b' }), t('2', { name: 'File 2' }), t('3', { name: 'file 10' }), t('4', { name: 'A' })], 'name')).toEqual(['4 1 3 2', '2 3 1 4'])
  })
  it('keeps torrents without a queue position, an end or a tracker last both ways', () => {
    expect(both([t('a', { priority: 0 }), t('b', { priority: 2 }), t('c', { priority: 1 })], 'priority')).toEqual(['c b a', 'b c a'])
    expect(both([t('a', { eta: 8640000 }), t('b', { eta: 9 }), t('c', { eta: 5 })], 'eta')).toEqual(['c b a', 'b c a'])
    expect(both([t('a', { tracker: '' }), t('b', { tracker: 'https://zeta.org/x' }), t('c', { tracker: 'udp://alpha.net:80' })], 'tracker')).toEqual(['c b a', 'b c a'])
  })
  it('orders equal dates by status, then name, the same both ways', () => {
    const list = [t('a', { state: 'stalledUP' }), t('b', { name: 'Z', state: 'downloading' }), t('c', { name: 'y', state: 'downloading' }), t('d', { added_on: 200000 })]
    expect(both(list, 'added_on')).toEqual(['c b a d', 'd c b a'])
  })
  it('counts the last activity by the minute, so torrents at work keep their places', () => {
    expect(sorted([t('b', { last_activity: 119 }), t('a', { last_activity: 61 }), t('c', { last_activity: 120 })], 'last_activity', 'desc')).toBe('c a b')
  })
  it('orders statuses as qui does, newest first within one', () => {
    const states = ['error', 'stoppedUP', 'stalledUP', 'uploading', 'queuedDL', 'downloading', 'forcedDL', 'unknown', 'metaDL', 'missingFiles', 'moving']
    expect(sorted(states.map(state => t(state, { state })), 'state', 'asc')).toBe('downloading metaDL forcedDL queuedDL uploading stoppedUP stalledUP moving error missingFiles unknown')
    expect(both([t('a'), t('b', { added_on: 200000 }), t('c')], 'state')).toEqual(['b a c', 'c a b'])
  })
  it('orders seeds and peers by all in the swarm, and filters by the connected ones', () => {
    const list = [t('a', { num_seeds: 5, num_complete: 5 }), t('b', { num_seeds: 0, num_complete: 90 })]
    expect(sorted(list, 'num_seeds', 'desc')).toBe('b a')
    expect(TORRENT_FILTER_COLUMNS.find(({ id }) => id === 'num_seeds')!.value(list[1])).toBe(0)
  })
  it('starts with the largest or newest on a first click, and with A for texts', () => {
    expect((['name', 'state', 'category', 'priority', 'size', 'added_on', 'eta', 'private'] as const).map(firstDirection)).toEqual(['asc', 'asc', 'asc', 'asc', 'desc', 'desc', 'desc', 'desc'])
  })
})
