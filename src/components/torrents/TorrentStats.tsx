import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDownUp, Database, Gauge, Globe, HardDrive, Network, Rabbit, Turtle, Layers, Users, type LucideIcon } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/PageHeader'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SwitchMark } from '@/components/ui/switch'
import { usePreferences, useTorrents, useTrackerMap, useTransferInfo } from '@/hooks/useApi'
import { toast, reportFailure } from '@/hooks/use-toast'
import { qbitClient } from '@/lib/api'
import { cn } from '@/lib/utils'
import { formatBytes, formatCount, formatDuration, formatMicroseconds, formatRatio } from '@/lib/format'
import { SpeedChart } from './SpeedChart'
import type { ServerState } from '@/lib/mainData'
import { torrentOverview } from '@/lib/torrentOverview'
import { CONNECTION_LABELS } from '@/lib/statusNotes'
import { t } from '@/i18n'
import { FILL_PAGE } from '@/lib/pageScroll'

const size = (bytes: number | undefined) => (bytes === undefined ? '-' : formatBytes(bytes))
const count = (value: number | undefined) => (value === undefined ? '-' : formatCount(value))
const limit = (bytes: number | undefined) => (bytes === undefined ? '-' : bytes > 0 ? `${formatBytes(bytes)}/s` : t('Unlimited'))

function Fact({ icon, label, value, className }: { icon: ReactNode; label: string; value: string; className?: string }) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2 rounded-md bg-muted/60 px-3 py-2', className)}>
      <span className="shrink-0 text-muted-foreground">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm wrap-anywhere tabular-nums">{value}</p>
      </div>
    </div>
  )
}

// Switches qBittorrent between its normal and alternative ("slow") speed limits. Pressed and amber
// while the alternative ones are on, like the speeds in the header.
function AlternativeLimitsButton({ on }: { on: boolean }) {
  const queryClient = useQueryClient()
  const { data: prefs } = usePreferences()
  const [pending, setPending] = useState(false)
  const rate = (bytes: unknown) => (Number(bytes) > 0 ? `${formatBytes(Number(bytes))}/s` : t('Unlimited'))
  const rates = prefs ? `↓ ${rate(prefs.alt_dl_limit)} · ↑ ${rate(prefs.alt_up_limit)}` : undefined

  const toggle = async () => {
    setPending(true)
    try {
      await qbitClient.toggleSpeedLimitsMode()
      await queryClient.invalidateQueries({ queryKey: ['torrents'] })
      if (on) toast.success(t('Alternative speed limits off'), { description: t('Your normal speed limits apply') })
      else toast.success(t('Alternative speed limits on'), { description: rates })
    } catch (e) {
      reportFailure(t('Failed to change speed limits'), e)
    } finally {
      setPending(false)
    }
  }

  // Beside the limits it swaps, or below them on phones, and named like them.
  const label = on ? t('Alternative speed limits on') : t('Alternative speed limits off')
  return (
    <Button
      type="button"
      variant="outline"
      aria-pressed={on}
      aria-label={t('Alternative speed limits')}
      title={rates ? `${label}: ${rates}` : label}
      // Not greyed out while it's sent: the keyboard would lose its place.
      onClick={() => { if (!pending) void toggle() }}
      className={cn('h-auto min-h-11 max-w-full grow justify-start gap-3 rounded-md px-3 has-[>svg]:px-3 py-1.5 text-start whitespace-normal sm:grow-0', on && 'border-amber-500/40 bg-amber-500/15 text-amber-700 hover:bg-amber-500/25 dark:border-amber-500/40 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 dark:text-amber-400')}
    >
      {/* A rabbit at full speed, a turtle while the slower limits apply. */}
      {on ? <Turtle className="size-5" /> : <Rabbit className="size-5" />}
      <span className="min-w-0 font-normal">
        <span className={cn('block text-xs wrap-anywhere', !on && 'text-muted-foreground')}>{t('Alternative speed limits')}</span>
        <span className="block">{on ? t('On') : t('Off')}</span>
      </span>
      <SwitchMark on={on} className="ms-auto text-[1.625rem]" />
    </Button>
  )
}

// qBittorrent's connection status and statistics, as a page like Logs.
export function StatisticsView() {
  return (
    // The card stops at the bottom of the screen and only its contents scroll.
    <div className={FILL_PAGE}>
      <PageHeader title={t('Statistics')} />
      <Card className="min-h-0">
        <CardContent className="min-h-0 space-y-4 overflow-y-auto">
          <Statistics />
        </CardContent>
      </Card>
    </div>
  )
}

// The same, over the page, from the speeds in the header.
export function StatisticsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] space-y-4 overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('Statistics')}</DialogTitle>
        </DialogHeader>
        <Statistics />
      </DialogContent>
    </Dialog>
  )
}

// What this session and all of them moved, beside each other to compare.
function TransferTotals({ state }: { state: ServerState }) {
  const { dl_info_data: down, up_info_data: up } = state
  const sessionRatio = down === undefined || up === undefined || (!down && !up) ? '-' : formatRatio(down ? up / down : Infinity)
  const rows: [string, string, string][] = [
    [t('Downloaded'), size(down), size(state.alltime_dl)],
    [t('Uploaded'), size(up), size(state.alltime_ul)],
    [t('Ratio'), sessionRatio, state.global_ratio ?? '-'],
    // qBittorrent counts it for the session only.
    [t('Wasted'), size(state.total_wasted_session), '-'],
  ]
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-muted-foreground">
        <tr className="*:pb-1 *:align-bottom *:font-medium">
          <th scope="col" className="text-start"><span className="flex items-center gap-1.5"><ArrowDownUp className="size-3.5 shrink-0" />{t('Transfer')}</span></th>
          <th scope="col" className="ps-4 text-end">{t('This session')}</th>
          <th scope="col" className="ps-4 text-end">{t('All time')}</th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {rows.filter(([, session, all]) => session !== '-' || all !== '-').map(([label, session, all]) => (
          <tr key={label} className="*:py-1.5">
            <th scope="row" className="text-start font-normal text-muted-foreground">{label}</th>
            <td className="ps-4 text-end whitespace-nowrap tabular-nums">{session}</td>
            <td className="ps-4 text-end whitespace-nowrap tabular-nums">{all}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Statistics() {
  const { data: state } = useTransferInfo()
  const { data: torrents } = useTorrents()
  const { data: trackerMap } = useTrackerMap()
  const sessionPaused = state?.session_state === true
  const connection = CONNECTION_LABELS[state?.connection_status ?? '']

  const overview = useMemo(() => (torrents ? torrentOverview(torrents, state?.dl_info_speed ?? 0, trackerMap ?? {}) : null), [torrents, state?.dl_info_speed, trackerMap])
  const allGroups: { title: string; icon: LucideIcon; rows: [string, string][] }[] = state ? [
    {
      title: t('Storage'),
      icon: HardDrive,
      rows: [
        [t('Free space'), size(state.free_space_on_disk)],
      ],
    },
    {
      title: t('Cache and disk'),
      icon: Database,
      rows: [
        [t('Read cache hits'), state.read_cache_hits !== undefined ? `${state.read_cache_hits}%` : '-'],
        [t('Read cache overload'), state.read_cache_overload !== undefined ? `${state.read_cache_overload}%` : '-'],
        [t('Write cache overload'), state.write_cache_overload !== undefined ? `${state.write_cache_overload}%` : '-'],
        [t('Total buffer size'), size(state.total_buffers_size)],
        [t('Queued disk jobs'), count(state.queued_io_jobs)],
        // In microseconds, though qBittorrent up to 5.2 calls them ms.
        [t('Average time in queue'), state.average_time_queue === undefined ? '-' : formatMicroseconds(state.average_time_queue)],
        [t('Total queued size'), size(state.total_queued_size)],
      ],
    },
    // Across every torrent, from the list already loaded, after what qBittorrent reports.
    ...(overview ? [
      {
        title: t('Torrents'),
        icon: Layers,
        rows: [
          [t('All torrents'), count(overview.total)],
          [t('Total size of torrents'), formatBytes(overview.size)],
          [t('Downloading'), count(overview.downloading)],
          [t('Seeding'), count(overview.seeding)],
          [t('Stalled'), count(overview.stalled)],
          [t('Stopped'), count(overview.stopped)],
          [t('Errored'), count(overview.errored)],
          [t('Private'), count(overview.private)],
          [t('Trackers'), count(overview.trackers)],
          [t('Left to download'), formatBytes(overview.remaining)],
          // At the current download speed. Left out with nothing left to download.
          [t('Time left at this speed'), !overview.remaining ? '-' : overview.eta === null ? '∞' : formatDuration(overview.eta)],
          [t('Downloaded by these torrents'), formatBytes(overview.downloaded)],
          [t('Uploaded by these torrents'), formatBytes(overview.uploaded)],
          [t('Their ratio'), overview.ratio === null ? '-' : overview.ratio === Infinity ? '∞' : overview.ratio.toFixed(2)],
        ] as [string, string][],
      },
    ] : []),
  ] : []
  // Rows this qBittorrent doesn't report are left out, and so is a group left empty.
  const groups = allGroups
    .map(group => ({ ...group, rows: group.rows.filter(([, value]) => value !== '-') }))
    .filter(group => group.rows.length > 0)

  return (
    <>
        {!state ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t('Loading statistics...')}</p>
        ) : (
          <>
            <div className={cn('space-y-2.5 rounded-md border px-3 py-2.5', !connection && 'text-muted-foreground')}>
              <div className="flex items-center gap-3">
                <span className={cn('size-2.5 shrink-0 rounded-full', sessionPaused ? 'bg-muted-foreground' : connection?.dot ?? 'bg-muted-foreground')} aria-hidden />
                <div className="min-w-0">
                  <p className={cn('text-sm font-medium', !sessionPaused && connection?.text)}>
                    {connection?.label ?? t('Connection status unknown')}{sessionPaused && t(', all transfers paused')}
                  </p>
                  {connection && <p className="text-xs text-muted-foreground">{connection.description}</p>}
                </div>
              </div>
            </div>

            <section>
              <h3 className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Gauge className="size-3.5" />{t('Speed')}</h3>
              <SpeedChart />
              {/* The limits in force, which are the alternative ones while those are on. */}
              <div className="mt-2 flex flex-wrap gap-2">
              <dl className={cn('grid min-w-0 grow basis-64 grid-cols-2 gap-2 text-sm', state.use_alt_speed_limits && 'text-amber-700 dark:text-amber-400')}>
                <div className="rounded-md bg-muted/60 px-3 py-1.5">
                  <dt className="text-xs text-muted-foreground">{t('Download limit')}</dt>
                  <dd className="tabular-nums">↓ {limit(state.dl_rate_limit)}</dd>
                </div>
                <div className="rounded-md bg-muted/60 px-3 py-1.5">
                  <dt className="text-xs text-muted-foreground">{t('Upload limit')}</dt>
                  <dd className="tabular-nums">↑ {limit(state.up_rate_limit)}</dd>
                </div>
              </dl>
              <AlternativeLimitsButton on={state.use_alt_speed_limits === true} />
              </div>
            </section>

            {/* As far below the limits as those are apart. Equal boxes that fill each row. With little room an address takes a row of its own; with
                both addresses there are two rows, as an IPv6 one is long. */}
            <div className="@container -mt-2">
              <div className={cn('grid grid-cols-2 gap-2 *:min-w-0', !state.last_external_address_v4 !== !state.last_external_address_v6 && '@lg:grid-cols-3')}>
                <Fact icon={<Network className="size-4" />} label={t('DHT nodes')} value={count(state.dht_nodes)} />
                <Fact icon={<Users className="size-4" />} label={t('Connected peers')} value={count(state.total_peer_connections)} />
                {state.last_external_address_v4 && <Fact className="col-span-2 @lg:col-span-1" icon={<Globe className="size-4" />} label={t('External address (IPv4)')} value={state.last_external_address_v4} />}
                {state.last_external_address_v6 && <Fact className="col-span-2 @lg:col-span-1" icon={<Globe className="size-4" />} label={t('External address (IPv6)')} value={state.last_external_address_v6} />}
              </div>
            </div>

            {/* On wide screens beside each other, so a value stays near its name. */}
            <div className="@container">
            <div className="grid gap-x-10 gap-y-4 @2xl:grid-cols-2">
            {[groups.filter(group => group.icon !== Layers), groups.filter(group => group.icon === Layers)].map((column, side) => (
            <div key={side} className="min-w-0 space-y-4">
            {side === 0 && <TransferTotals state={state} />}
            {column.map(group => (
              <section key={group.title}>
                <h3 className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><group.icon className="size-3.5" />{group.title}</h3>
                <dl className="divide-y text-sm">
                  {group.rows.map(([label, value], index) => (
                    <div key={index} className="flex justify-between gap-4 py-1.5">
                      {/* A long name wraps; the value never does. */}
                      <dt className="min-w-0 wrap-break-word text-muted-foreground">{label}</dt>
                      <dd className="shrink-0 text-end tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
            </div>
            ))}
            </div>
            </div>

            {state.average_time_queue !== undefined && state.average_time_queue > 1_000_000 && (
              <p className="text-xs text-amber-600">{t('Disk jobs are waiting {time} on average, so the disk may be slowing transfers.', { time: formatMicroseconds(state.average_time_queue) })}</p>
            )}
          </>
        )}
    </>
  )
}
