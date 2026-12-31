import { WorkIcon } from '@/components/WorkIcon'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { AddLinesForm } from './AddLinesForm'
import { Check, Eye, EyeOff, Globe, Pencil, Trash2 } from 'lucide-react'
import { ConfirmAction } from '@/components/ConfirmAction'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { disguiseText, useIncognito } from '@/lib/incognito'
import { useTorrentAction, useTorrentTrackers } from '@/hooks/useApi'
import { SearchInput } from '@/components/SearchInput'
import { ColumnsContextMenu, ColumnsMenu } from '@/components/ColumnMenuItems'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { formatDateTime, formatDuration, formatCount } from '@/lib/format'
import { useDetailsColumns, useDetailsTable } from '@/hooks/useDetailsTable'
import { useRemembered } from '@/hooks/useRemembered'
import { hidePasskeys } from '@/lib/passkeys'
import { ariaSort, nextSort, SortTitle, titleWidths } from './DetailsSort'
import { cn } from '@/lib/utils'
import { WebSeedsSection } from './WebSeedsSection'
import { toast } from '@/hooks/use-toast'
import { qbitClient } from '@/lib/api'
import { onePerLine } from '@/lib/onePerLine'
import { compareText, foldCase } from '@/lib/collate'
import type { TorrentTracker } from '@/types'
import { perLanguage, t } from '@/i18n'

// qBittorrent's tracker states, as its own Trackers list names them, with a color for each.
const STATUS = perLanguage((): Record<number, [label: string, className: string]> => ({
  0: [t('Disabled'), 'text-muted-foreground'],
  1: [t('Not contacted yet'), 'text-muted-foreground'],
  2: [t('Working'), 'tint text-green-600 dark:text-green-400'],
  3: [t('Updating'), 'tint text-blue-600 dark:text-blue-400'],
  4: [t('Not working'), 'tint text-red-600 dark:text-red-400'],
  5: [t('Tracker error'), 'tint text-red-600 dark:text-red-400'],
  6: [t('Unreachable'), 'tint text-red-600 dark:text-red-400'],
}))
// Newer qBittorrent says apart from the state that a tracker is being asked.
const statusCode = (tracker: TorrentTracker) => (tracker.updating ? 3 : tracker.status)
const statusOf = (tracker: TorrentTracker) => STATUS()[statusCode(tracker)] ?? [String(tracker.status), 'text-muted-foreground']
const count = (value: number | undefined) => Math.max(value ?? 0, 0)
// -1 is a number the tracker hasn't told, not none.
const countText = (value: number | undefined) => (value === undefined || value < 0 ? '-' : formatCount(value))

// How long until then; nothing planned is 0.
const timeUntil = (seconds: number | undefined) => (seconds ? formatDuration(Math.max(0, seconds - Date.now() / 1000)) : '-')

// The same plain icon for every tracker, as in the sidebar: fetching each tracker's own icon would
// tell it this address.
function TrackerUrl({ url }: { url: string }) {
  return (
    <p className="flex items-start gap-1.5 font-mono" dir="ltr">
      <Globe aria-hidden className="mt-px size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 break-all">{url}</span>
    </p>
  )
}

type SortField = 'url' | 'status' | 'tier' | 'seeds' | 'peers' | 'downloaded' | 'message' | 'next_announce' | 'min_announce'
// In rem, for every column but the address.
const WIDTHS = { status: 8.5, tier: 3.5, seeds: 4.5, peers: 4.5, downloaded: 7, message: 14, next_announce: 8, min_announce: 8 }
// Shown only once chosen.
const EXTRA_COLUMNS: SortField[] = ['message', 'next_announce', 'min_announce']
const SORT_FIELDS = perLanguage((): [SortField, string][] => [
  ['url', t('Tracker')], ['status', t('Status')], ['tier', t('Tier')], ['seeds', t('Seeds')], ['peers', t('Peers')], ['downloaded', t('Downloaded')],
  ['message', t('Message')], ['next_announce', t('Next announce')], ['min_announce', t('Min announce')],
])
const sortValue = (tracker: TorrentTracker, field: SortField): number | string => {
  switch (field) {
    case 'url': return tracker.url
    case 'status': return statusCode(tracker)
    case 'tier': return Number(tracker.tier) || 0
    case 'seeds': return count(tracker.num_seeds)
    case 'peers': return count(tracker.num_leeches)
    case 'downloaded': return count(tracker.num_downloaded)
    case 'message': return tracker.msg ?? ''
    case 'next_announce': case 'min_announce': return tracker[field] ?? 0
  }
}

// One tracker. `fields` are the table's columns, in order.
function TrackerRow({ hash, tracker, fields, bare, typed, onType }: { hash: string; tracker: TorrentTracker; fields: readonly SortField[]; bare: boolean; typed?: string; onType: (url: string | null) => void }) {
  const action = useTorrentAction()
  const editing = typed !== undefined
  const url = typed ?? tracker.url
  const fieldId = useId()

  const save = (e: FormEvent) => {
    e.preventDefault()
    const newUrl = url.trim()
    if (newUrl === tracker.url) {
      onType(null)
      return
    }
    action.mutateAsync({
      work: () => qbitClient.editTracker(hash, tracker.url, newUrl),
      failed: t('Failed to change tracker'),
    }).then(() => {
      onType(null)
      toast.success(t('Tracker changed'))
    }, () => undefined)
  }

  const remove = () => {
    action.mutateAsync({
      work: () => qbitClient.removeTrackers(hash, [tracker.url]),
      failed: t('Failed to remove tracker'),
    }).then(() => { toast.success(t('Tracker removed')) }, () => undefined)
  }

  // A tracker may name the torrent in what it says.
  const incognito = useIncognito()
  const address = bare ? tracker.url : hidePasskeys(tracker.url)
  const said = (tracker.msg ?? '').split(tracker.url).join(address)
  const message = incognito ? disguiseText(said) : said
  const seeds = countText(tracker.num_seeds)
  const peers = countText(tracker.num_leeches)
  const [statusLabel, statusClass] = statusOf(tracker)

  const editForm = (
    <form onSubmit={save} className="space-y-2">
          <Label htmlFor={fieldId} className="text-xs text-muted-foreground">{t('Tracker URL')}</Label>
          <Input id={fieldId} value={url} autoFocus required onChange={(e) => onType(e.target.value)} className="h-8 font-mono text-xs" dir="ltr" />
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant="outline" className="h-8 text-xs" disabled={action.isPending}><WorkIcon busy={action.isPending} icon={Check} />{t('Save')}</Button>
            <Button type="button" size="sm" variant="ghost" className="h-8 rounded-full text-xs" onClick={() => onType(null)}>{t('Cancel')}</Button>
          </div>
        </form>
  )
  if (editing) {
    return (
      <tr>
        <td colSpan={fields.length + 1} className="px-2 py-2">
          {/* As wide as the panel, whatever the columns take. */}
          <div className="sticky start-2 w-[calc(100cqw-1rem)]">{editForm}</div>
        </td>
      </tr>
    )
  }

  const buttons = (
    <div className="flex shrink-0 justify-end gap-0.5">
      <Button type="button" variant="ghost" size="icon" className="size-6 shrink-0" aria-label={t('Edit {url}', { url: address })} title={t('Edit tracker')} onClick={() => onType(tracker.url)}>
        <Pencil className="size-3" />
      </Button>
      <ConfirmAction
        small
        label={t('Remove {url}', { url: address })}
        title={t('Remove this tracker?')}
        message={t('{url} will be removed from this torrent. If it\'s a private tracker, you may need this URL to add it back.', { url: address })}
        confirmLabel={t('Remove')}
        disabled={action.isPending}
        onConfirm={remove}
      >
        <Trash2 className="size-3" />
      </ConfirmAction>
    </div>
  )
  const number = 'truncate px-2 py-1.5 tabular-nums'
  const cells: Record<SortField, ReactNode> = {
    // The tracker's own message, such as an error, goes under its address, unless it has a column.
    url: (
      <td key="url" className="min-w-0 px-2 py-1.5">
        <TrackerUrl url={address} />
        {message && !fields.includes('message') && <p className="mt-0.5 wrap-anywhere text-muted-foreground">{message}</p>}
      </td>
    ),
    status: <td key="status" className={cn('truncate px-2 py-1.5 whitespace-nowrap', statusClass)} title={statusLabel}>{statusLabel}</td>,
    tier: <td key="tier" className={number}>{tracker.tier}</td>,
    seeds: <td key="seeds" className={number}>{seeds}</td>,
    peers: <td key="peers" className={number}>{peers}</td>,
    downloaded: <td key="downloaded" className={number}>{countText(tracker.num_downloaded)}</td>,
    message: <td key="message" className="px-2 py-1.5 wrap-anywhere text-muted-foreground">{message || '-'}</td>,
    next_announce: <td key="next_announce" className={number} title={formatDateTime(tracker.next_announce)}>{timeUntil(tracker.next_announce)}</td>,
    min_announce: <td key="min_announce" className={number} title={formatDateTime(tracker.min_announce)}>{timeUntil(tracker.min_announce)}</td>,
  }
  return (
    <tr className="align-top hover:bg-muted/50" title={t('Seeds {seeds} · Peers {peers}', { seeds, peers })}>
      {fields.map(field => cells[field])}
      <td className="px-2 py-0.5">
        {buttons}
      </td>
    </tr>
  )
}

export function TrackersTab({ hash }: { hash: string }) {
  const { data: trackers, isLoading, isError } = useTorrentTrackers(hash)
  const action = useTorrentAction()
  const [newUrls, setNewUrls] = useState('')
  // What's typed for a tracker's new address, by its old one.
  const [edits, setEdits] = useState<Record<string, string>>({})
  const edit = (url: string) => ({
    typed: edits[url] as string | undefined,
    onType: (typed: string | null) => setEdits(({ [url]: _, ...others }) => (typed === null ? others : { ...others, [url]: typed })),
  })

  const add = (e: FormEvent) => {
    e.preventDefault()
    const urls = onePerLine(newUrls).trim()
    action.mutateAsync({
      work: () => qbitClient.addTrackers(hash, urls),
      failed: t('Failed to add trackers'),
    }).then(() => {
      // What was typed meanwhile stays.
      setNewUrls(now => (now === newUrls ? '' : now))
      toast.success(t('Trackers added'))
    }, () => undefined)
  }

  // qBittorrent lists DHT, PeX, and LSD here as pseudo-trackers, with ** around their names.
  // Sorted by clicking a column title; in qBittorrent's order at first.
  const table = useDetailsTable('trackers', SORT_FIELDS().map(([field]) => field), EXTRA_COLUMNS)
  const { sort, setSort } = table
  const labels = Object.fromEntries(SORT_FIELDS()) as Record<SortField, string>
  // The address takes the room the others leave.
  // When it asks its trackers next, qBittorrent says from 5.2.
  const tellsAnnounces = !!trackers?.some(tracker => tracker.next_announce !== undefined)
  const offered = (field: SortField) => tellsAnnounces || !field.endsWith('_announce')
  const columnsMenu = table.columnsMenu(labels, 'url', offered)
  const fields = table.shown.filter(offered)
  const columns = titleWidths(fields, labels, WIDTHS, 12)
  const { frame, handle, titleProps, style, colgroup } = useDetailsColumns(table, columns, '4rem', '12rem')
  const sortBy = (field: SortField) => setSort(nextSort(sort ?? { field: 'tier', descending: false }, field, field !== 'url' && field !== 'tier' && field !== 'status'))
  const [search, setSearch] = useState('')
  const all = (trackers ?? []).filter(tracker => !tracker.url.startsWith('**'))
  // Keys in the addresses are hidden until asked for, and again after a reload; always in incognito mode.
  const [shownKeys, setShownKeys] = useRemembered('trackers.passkeys', false)
  const incognito = useIncognito()
  const bare = shownKeys && !incognito
  const withKeys = !incognito && all.some(tracker => hidePasskeys(tracker.url) !== tracker.url)
  const keysLabel = bare ? t('Hide passkeys') : t('Show passkeys')
  // The search matches the address and the tracker's message.
  const wanted = foldCase(search.trim())
  const real = wanted ? all.filter(tracker => foldCase(`${tracker.url} ${tracker.msg ?? ''}`).includes(wanted)) : all
  if (sort) real.sort((a, b) => {
    const x = sortValue(a, sort.field)
    const y = sortValue(b, sort.field)
    const order = typeof x === 'number' && typeof y === 'number' ? x - y : compareText(String(x), String(y))
    return sort.descending ? -order : order
  })

  const status = (text: string) => <p className="py-6 text-center text-xs text-muted-foreground">{text}</p>
  const headCell = 'relative truncate px-2 py-1 text-start text-xs font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase'

  return (
    // By the room in the panel, which shares the window with the menu and the filters.
    <div className="@container space-y-4 px-0 pt-1 pb-3">
      <section>
        {/* The search, how many trackers there are, and the sorting, on one row, as in Content. */}
        <div className="flex items-center gap-2 px-2 pb-1.5">
          <SearchInput aria-label={t('Search')} placeholder={t('Search')} value={search} onValueChange={setSearch} className="w-40 min-w-0 shrink sm:w-64" inputClassName="h-7 text-xs" />
          <span className="ms-auto shrink-0 text-xs text-muted-foreground tabular-nums">{trackers && (all.length === 1 ? t('1 tracker') : t('{count} trackers', { count: all.length }))}</span>
          {/* The icon shows how they are now, the label what a click does. Greyed out with nothing to hide. */}
          <Button type="button" variant="outline" size="icon" className="size-7 shrink-0" disabled={!withKeys} aria-label={keysLabel} title={keysLabel} onClick={() => setShownKeys(!shownKeys)}>
            {bare ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
          </Button>
          <ColumnsMenu {...columnsMenu} small />
        </div>
        {isLoading ? status(t('Loading trackers...'))
          : isError && !trackers ? status(t('Couldn\'t load trackers'))
          : all.length === 0 ? status(t('No trackers'))
          : real.length === 0 ? status(t('Nothing matches'))
          : (
            <div ref={frame} className="relative overflow-x-auto">
            <table className="table-fixed text-xs" style={style}>
              {colgroup}
              <ContextMenu>
              <ContextMenuTrigger asChild>
              <thead>
                <tr className="border-b">
                  {columns.map(({ field }) => (
                    <th key={field} {...titleProps(field)} aria-sort={ariaSort(sort, field)} className={cn(headCell, titleProps(field).className)} title={field === 'downloaded' ? t('How many have downloaded it in full, as the tracker says') : undefined}>
                      <SortTitle field={field} sort={sort ?? { field: '' as SortField, descending: false }} onSort={sortBy}>{labels[field]}</SortTitle>{handle(field, labels[field])}
                    </th>
                  ))}
                  <th className={headCell}><span className="sr-only">{t('Edit tracker')}</span></th>
                </tr>
              </thead>
              </ContextMenuTrigger>
              <ColumnsContextMenu {...columnsMenu} />
              </ContextMenu>
              <tbody translate="no">
                {real.map(tracker => <TrackerRow key={tracker.url} hash={hash} tracker={tracker} fields={fields} bare={bare} {...edit(tracker.url)} />)}
              </tbody>
            </table>
            </div>
          )}
      </section>

      <AddLinesForm id="new-trackers" label={t('Add trackers, one URL per line')} placeholder={t('udp://tracker.example.com:6969/announce')} value={newUrls} onChange={setNewUrls} onSubmit={add} pending={action.isPending} button={t('Add trackers')} widthOf={t('Add web seeds')} className="border-t px-2 pt-3" />

      <WebSeedsSection hash={hash} />
    </div>
  )
}
