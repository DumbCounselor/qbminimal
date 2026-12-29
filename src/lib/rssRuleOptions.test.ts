import { expect, it } from 'vitest'
import type { RSSRule } from '@/types'
import { changedOnTop, episodeFilter, ruleAdding, ruleLimitProblem, withRuleAdding } from './rssRuleOptions'

it.each([
  ['', ''], ['  ', ''], ['1x2;8-15;30-;', '1x2;8-15;30-;'], ['1x2;8-15', '1x2;8-15;'], ['1X2; 8-15 ;', '1x2;8-15;'], ['1x2,5', '1x2;5;'], ['01x05', '01x05;'],
  ['2', null], ['S01E02', null], ['1x', null], ['1xa;', null], ['1x1-2-3;', null],
])('reads the episodes "%s" the way qBittorrent does', (typed, stored) => expect(episodeFilter(typed)).toBe(stored))

it('turns automatic management off only when another location is entered', () => {
  const rule = { enabled: true, mustContain: '', mustNotContain: '', useRegex: false, affectedFeeds: [], assignedCategory: '', savePath: '', torrentParams: { use_auto_tmm: true, save_path: '' } } as RSSRule
  const adding = { tags: '', addStopped: '', contentLayout: '', dlLimitKiB: '', upLimitKiB: '', shareLimits: { mode: 'global', ratio: '', seedingMinutes: '', inactiveMinutes: '', action: 'Default' } } as const
  expect(withRuleAdding(rule, adding).torrentParams).toMatchObject({ use_auto_tmm: true })
  expect(withRuleAdding({ ...rule, savePath: '/data/tv' }, adding).torrentParams).toMatchObject({ use_auto_tmm: false, save_path: '/data/tv' })
})

it('keeps a rule\'s limits as they are, and stores the ones typed', () => {
  const rule = { enabled: true, mustContain: '', mustNotContain: '', useRegex: false, affectedFeeds: [], assignedCategory: '', savePath: '',
    torrentParams: { download_limit: 1000, upload_limit: -1, ratio_limit: 1.5, seeding_time_limit: -2, inactive_seeding_time_limit: -2, share_limit_action: 'Remove' } } as RSSRule
  const adding = ruleAdding(rule)
  expect(adding).toMatchObject({ dlLimitKiB: '1', upLimitKiB: '', shareLimits: { mode: 'custom', ratio: '1.5', action: 'Remove' } })
  // Nothing changed: 1000 bytes stay 1000, though the field shows 1 KiB.
  const before = withRuleAdding(rule, adding).torrentParams!
  expect(changedOnTop(rule.torrentParams!, before, before)).toEqual(rule.torrentParams)
  expect(withRuleAdding(rule, { ...adding, upLimitKiB: '50', shareLimits: { ...adding.shareLimits, mode: 'global' } }).torrentParams)
    .toMatchObject({ upload_limit: 51200, ratio_limit: -2, seeding_time_limit: -2, share_limit_action: 'Default' })
  expect(ruleLimitProblem({ ...adding, dlLimitKiB: '-3' })).toMatch(/Speed limits/)
  expect(ruleLimitProblem({ ...adding, shareLimits: { ...adding.shareLimits, seedingMinutes: '1.5' } })).toMatch(/seeding limits/)
  // A rule without limits gets none.
  expect(withRuleAdding({ ...rule, torrentParams: {} }, ruleAdding({ ...rule, torrentParams: {} })).torrentParams).not.toHaveProperty('ratio_limit')
})
