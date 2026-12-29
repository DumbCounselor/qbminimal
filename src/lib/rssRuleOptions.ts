import type { RSSRule } from '@/types'
import { parseSpeedLimit, SHARE_LIMIT_HELP, SPEED_LIMIT_HELP } from './addTorrent'
import { toKiB } from './format'
import { getShareLimitForm, parseShareLimits, type ShareLimitForm } from './shareLimits'
import { parseTags } from './torrentFilters'

// A rule's episodes as qBittorrent reads them, such as "1x2;8-15;30-;". Without the last semicolon, or
// with a space in it, qBittorrent takes the rule but never finds a match. Null when it can't be read.
export function episodeFilter(text: string): string | null {
  const parts = text.toLowerCase().replace(/\s+/g, '').split(/[;,]/).filter(Boolean)
  if (!parts.length) return ''
  const filter = `${parts.join(';')};`
  return /^\d{1,4}x(\d{1,4}(-\d{0,4})?;)+$/.test(filter) ? filter : null
}

// What a rule does with the torrents it adds, beyond category and save location. qBittorrent 4.6
// and newer keep these in torrentParams, which wins over the older top-level fields when present,
// so both are written.
export type Choice3 = '' | 'true' | 'false'
export type ContentLayout = '' | 'Original' | 'Subfolder' | 'NoSubfolder'

export interface RuleAdding {
  tags: string
  // '' follows qBittorrent's global setting.
  addStopped: Choice3
  contentLayout: ContentLayout
  // Blank: no limit.
  dlLimitKiB: string
  upLimitKiB: string
  shareLimits: ShareLimitForm
}

const LAYOUTS: ContentLayout[] = ['Original', 'Subfolder', 'NoSubfolder']

// What a rule without limits of its own has: qBittorrent's.
const USUAL_LIMITS = { ratio_limit: -2, seeding_time_limit: -2, inactive_seeding_time_limit: -2, share_limit_action: 'Default' }
const speedText = (limit: unknown) => (typeof limit === 'number' && limit > 0 ? toKiB(limit) : '')

// What's wrong with the limits typed for a rule, or null.
export function ruleLimitProblem(adding: RuleAdding): string | null {
  if (parseSpeedLimit(adding.dlLimitKiB) === null || parseSpeedLimit(adding.upLimitKiB) === null) return SPEED_LIMIT_HELP()
  return adding.shareLimits.mode === 'custom' && !parseShareLimits(adding.shareLimits) ? SHARE_LIMIT_HELP() : null
}

// The limits as a rule stores them. Those it neither has nor is given are left out.
function limitParams(adding: RuleAdding, params: Record<string, unknown>): Record<string, unknown> {
  const share = parseShareLimits(adding.shareLimits)
  return {
    ...((adding.dlLimitKiB.trim() || 'download_limit' in params) && { download_limit: parseSpeedLimit(adding.dlLimitKiB) }),
    ...((adding.upLimitKiB.trim() || 'upload_limit' in params) && { upload_limit: parseSpeedLimit(adding.upLimitKiB) }),
    ...(share && (adding.shareLimits.mode !== 'global' || 'ratio_limit' in params) && {
      ratio_limit: share.ratioLimit,
      seeding_time_limit: share.seedingTimeLimit,
      inactive_seeding_time_limit: share.inactiveSeedingTimeLimit,
      share_limit_action: share.shareLimitAction,
      ...(share.shareLimitsMode !== undefined && { share_limits_mode: share.shareLimitsMode }),
    }),
  }
}

// `limitsMode`: qBittorrent lets a rule choose whether any or every seeding limit counts.
export function ruleAdding(rule: RSSRule, limitsMode = false): RuleAdding {
  const params = rule.torrentParams ?? {}
  const stopped = 'stopped' in params ? params.stopped : rule.addPaused
  const layout = String(('content_layout' in params ? params.content_layout : rule.torrentContentLayout) ?? '')
  return {
    tags: Array.isArray(params.tags) ? params.tags.join(', ') : '',
    addStopped: typeof stopped === 'boolean' ? String(stopped) as Choice3 : '',
    contentLayout: LAYOUTS.includes(layout as ContentLayout) ? layout as ContentLayout : '',
    dlLimitKiB: speedText(params.download_limit),
    upLimitKiB: speedText(params.upload_limit),
    shareLimits: getShareLimitForm({ ...USUAL_LIMITS, ...(limitsMode && { share_limits_mode: 'Default' }), ...(params as Partial<typeof USUAL_LIMITS>) }),
  }
}

// The rule as qBittorrent stores it, with the category, save location and the choices above.
export function withRuleAdding(rule: RSSRule, adding: RuleAdding): RSSRule {
  const { stopped: _stopped, content_layout: _layout, ...params } = rule.torrentParams ?? {}
  const stopped = adding.addStopped === '' ? null : adding.addStopped === 'true'
  const layout = adding.contentLayout || null
  return {
    ...rule,
    addPaused: stopped,
    torrentContentLayout: layout,
    torrentParams: {
      // A rule saved before had its location decide this; a set save location means manual mode.
      ...(!rule.torrentParams && rule.savePath && { use_auto_tmm: false }),
      ...params,
      // qBittorrent ignores the location with automatic management, so entering another turns that off.
      ...(rule.savePath && rule.torrentParams && rule.savePath !== rule.torrentParams.save_path && { use_auto_tmm: false }),
      category: rule.assignedCategory,
      save_path: rule.savePath,
      tags: parseTags(adding.tags),
      ...(stopped !== null && { stopped }),
      ...(layout && { content_layout: layout }),
      ...limitParams(adding, params),
    },
  }
}

// `now` with what differs between `before` and `after`: a key changed or added takes its new value, one left out goes.
export function changedOnTop<T extends object>(now: T, before: T, after: T): T {
  const result = { ...now }
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof T>) {
    if (JSON.stringify(before[key]) === JSON.stringify(after[key])) continue
    if (key in after) result[key] = after[key]
    else delete result[key]
  }
  return result
}
