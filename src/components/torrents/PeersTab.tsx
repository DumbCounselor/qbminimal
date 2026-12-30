import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { AddLinesForm } from './AddLinesForm'
import { Ban } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmAction'
import { Button } from '@/components/ui/button'
import { useTorrentAction, useTorrentPeers } from '@/hooks/useApi'
import { toast } from '@/hooks/use-toast'
import { qbitClient } from '@/lib/api'
import { compareText, foldCase } from '@/lib/collate'
import { parsePeerAddresses } from '@/lib/peers'
import { formatBytes, wholePercent } from '@/lib/format'
import { useIncognito } from '@/lib/incognito'
import { cn } from '@/lib/utils'
import { DOWN_SPEED_COLOR, UP_SPEED_COLOR } from '@/lib/torrentState'
import type { TorrentPeer } from '@/types'
import { ColumnsContextMenu, ColumnsMenu } from '@/components/ColumnMenuItems'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { SearchInput } from '@/components/SearchInput'
import { useDetailsColumns, useDetailsTable } from '@/hooks/useDetailsTable'
import { ariaSort, nextSort, SortTitle, titleWidth, type ListSort } from './DetailsSort'
import { PeerFlag } from './PeerFlag'
import { t } from '@/i18n'

type SortField = 'ip' | 'country' | 'host_name' | 'port' | 'connection' | 'flags' | 'client' | 'peer_id_client' | 'progress' | 'dl_speed' | 'up_speed' | 'downloaded' | 'uploaded' | 'relevance' | 'files'

const sortFields: [SortField, () => string][] = [
  ['ip', () => t('IP address')],
  ['country', () => t('Country')],
  ['host_name', () => t('Host name')],
  ['port', () => t('Port')],
  ['connection', () => t('Connection')],
  ['flags', () => t('Flags')],
  ['client', () => t('Client')],
  ['peer_id_client', () => t('Peer ID client')],
  ['progress', () => t('Progress')],
  ['dl_speed', () => t('Down speed')],
  ['up_speed', () => t('Up speed')],
  ['downloaded', () => t('Downloaded')],
  ['uploaded', () => t('Uploaded')],
  ['relevance', () => t('Relevance')],
  ['files', () => t('Files')],
]

// Each column's width in rem, in the order of sortFields. The address takes the room left.
const WIDTHS: Record<Exclude<SortField, 'ip'>, number> = { country: 8, host_name: 12, port: 4.5, connection: 7.5, flags: 5.5, client: 9, peer_id_client: 9, progress: 6, dl_speed: 7, up_speed: 7, downloaded: 7, uploaded: 7, relevance: 6, files: 14 }
// Shown only once chosen.
const EXTRA_COLUMNS: SortField[] = ['country', 'host_name', 'port', 'peer_id_client', 'relevance', 'files']

// The fastest downloads first, until another order is picked.
const DEFAULT_SORT: ListSort<SortField> = { field: 'dl_speed', descending: true }

// IPv4 by octets, so 10.0.0.9 comes before 10.0.0.10. Anything else (IPv6) sorts after, as text.
function compareIp(a: string, b: string) {
  const octets = (ip: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) ? ip.split('.').map(Number) : null
  const x = octets(a), y = octets(b)
  if (x && y) return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || x[3] - y[3]
  if (x) return -1
  if (y) return 1
  return compareText(a, b)
}

const TEXTS = new Set<SortField>(['country', 'host_name', 'connection', 'flags', 'client', 'peer_id_client', 'files'])
function comparePeers(field: SortField, [idA, a]: [string, TorrentPeer], [idB, b]: [string, TorrentPeer]) {
  if (field === 'ip') return compareIp(a.ip ?? idA, b.ip ?? idB)
  if (TEXTS.has(field)) return compareText(String(a[field] ?? ''), String(b[field] ?? ''))
  return Number(a[field] ?? 0) - Number(b[field] ?? 0)
}

// Rounded down, so only a peer with everything reads 100%.
const percent = (fraction: number | undefined) => `${wholePercent((fraction ?? 0) * 10) / 10}%`
const speed = (bytes: number | undefined, color: string) =>
  bytes && bytes > 0 ? <span className={color}>{formatBytes(bytes)}/s</span> : <span className="text-muted-foreground/60">-</span>

function PeerCell({ id, peer, field }: { id: string; peer: TorrentPeer; field: SortField }) {
  const incognito = useIncognito()
  switch (field) {
    case 'ip': return (
      <div className="flex min-w-0 items-center gap-2">
        <PeerFlag code={peer.country_code} country={peer.country} />
        <span className="min-w-0 truncate font-mono tabular-nums" dir="ltr" title={peer.ip ?? id}>{peer.ip ?? id}</span>
      </div>
    )
    case 'country': case 'host_name': case 'peer_id_client': return <span className="text-muted-foreground" title={peer[field] || undefined}>{peer[field] || '-'}</span>
    // The files' real names, which incognito mode leaves out.
    case 'files': return incognito ? '-' : <span className="text-muted-foreground" dir="auto" title={peer.files || undefined}>{peer.files?.split('\n').filter(Boolean).join(', ') || '-'}</span>
    case 'port': return peer.port ?? '-'
    case 'connection': return peer.connection || '-'
    // What the letters mean, on hover.
    case 'flags': return <span className="font-mono" dir="ltr" title={peer.flags_desc || undefined}>{peer.flags?.trim() || '-'}</span>
    case 'client': return <span className="text-muted-foreground" title={peer.client || undefined}>{peer.client || t('Unknown client')}</span>
    case 'progress': case 'relevance': return percent(peer[field])
    case 'dl_speed': return speed(peer.dl_speed, DOWN_SPEED_COLOR)
    case 'up_speed': return speed(peer.up_speed, UP_SPEED_COLOR)
    case 'downloaded': case 'uploaded': return formatBytes(peer[field] ?? 0)
  }
}

// The ban button stays in view at the row's end while the columns scroll sideways.
const PINNED_END = 'sticky end-0 bg-card'

function PeerRow({ id, peer, fields, children }: { id: string; peer: TorrentPeer; fields: SortField[]; children: ReactNode }) {
  return (
    <tr className="group align-middle hover:bg-muted/50">
      {fields.map(field => <td key={field} className="truncate px-2 py-1.5 tabular-nums"><PeerCell id={id} peer={peer} field={field} /></td>)}
      <td className={cn('px-1 py-0.5 group-hover:bg-[color-mix(in_oklab,var(--muted)_50%,var(--card))]', PINNED_END)}>
        <div className="flex h-6 justify-end">{children}</div>
      </td>
    </tr>
  )
}

export function PeersTab({ hash }: { hash: string }) {
  const { data, isLoading, isError } = useTorrentPeers(hash)
  const peers = data?.peers
  const action = useTorrentAction()
  const [newPeers, setNewPeers] = useState('')

  const add = async (e: FormEvent) => {
    e.preventDefault()
    const { valid, invalid } = parsePeerAddresses(newPeers)
    if (invalid.length > 0 || valid.length === 0) {
      toast.error(t('Enter peers as IP:port'), { description: invalid.length > 0 ? t('Can\'t use: {value}', { value: invalid.join(', ') }) : undefined })
      return
    }

    try {
      const results = await action.mutateAsync({
        work: () => qbitClient.addPeers([hash], valid),
        failed: t('Failed to add peers'),
      }) as Awaited<ReturnType<typeof qbitClient.addPeers>>
      // What was typed meanwhile stays.
      setNewPeers(now => (now === newPeers ? '' : now))
      const { added = 0, failed = 0 } = results[hash] ?? {}
      if (failed > 0) toast.warning(t('Added {added}, couldn\'t add {failed}', { added, failed }), { description: t('The Logs page may say why.') })
      else toast.success(added === 1 ? t('Peer added') : t('Added {added} peers', { added }))
    } catch {
      // The action already showed the error.
    }
  }

  const ban = (address: string) => {
    action.mutateAsync({
      work: () => qbitClient.banPeers([address]),
      failed: t('Failed to ban peer'),
    }).then(() => { toast.success(t('Peer banned')) }, () => undefined)
  }

  // Fastest downloads first until a column is picked; the titles mark only an order picked.
  const table = useDetailsTable('peers', sortFields.map(([field]) => field), EXTRA_COLUMNS)
  const { sort: picked, setSort: setPicked } = table
  const labels = Object.fromEntries(sortFields.map(([field, label]) => [field, label()])) as Record<SortField, string>
  const fields = table.shown
  // Titles too long for their columns share what the panel has to spare.
  const needed = fields.reduce((sum, field) => sum + (field === 'ip' ? 11 : WIDTHS[field]), 2.5)
  const { frame, handle, titleProps, style, colgroup } = useDetailsColumns(table, fields.map(field => (field === 'ip' ? { field } : { field, width: titleWidth(labels[field], WIDTHS[field], needed, fields.length) })), '2.5rem', '11rem')
  const columnsMenu = table.columnsMenu(labels, 'ip')
  const sort = picked ?? DEFAULT_SORT
  // The search matches the address, client, country and host name.
  const [search, setSearch] = useState('')
  const total = Object.keys(peers ?? {}).length
  const entries = useMemo(() => {
    const wanted = foldCase(search.trim())
    const list = Object.entries(peers ?? {}).filter(([id, peer]) => !wanted || [peer.ip ?? id, peer.client, peer.country, peer.host_name].some(value => value && foldCase(value).includes(wanted)))
    return list.sort((a, b) => (sort.descending ? -1 : 1) * comparePeers(sort.field, a, b))
  }, [peers, sort, search])
  const noSort = { field: '' as SortField, descending: false }
  const sortBy = (field: SortField) => setPicked(nextSort(picked ?? noSort, field))

  const status = (text: string) => <p className="py-6 text-center text-xs text-muted-foreground">{text}</p>
  const headCell = 'relative truncate px-2 py-1 text-start text-xs font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase'

  // An I2P peer has no IP address, and qBittorrent bans nothing else.
  // The question is asked here, not in the row, as the row goes when the peer disconnects.
  const [banning, setBanning] = useState({ open: false, id: '', ip: '' })
  const banButton = (id: string, { ip }: TorrentPeer) => ip && (
    <Button type="button" variant="ghost" size="icon" tone="red" className="size-6 shrink-0" aria-label={t('Ban {value}', { value: ip })} title={t('Ban {value}', { value: ip })} disabled={action.isPending} onClick={() => setBanning({ open: true, id, ip })}>
      <Ban className="size-3" />
    </Button>
  )


  return (
    <div className="@container space-y-4 pt-1 pb-3">
      <section>
        {/* The search, how many peers there are, and the sorting, on one row, as in Content. */}
        <div className="flex items-center gap-2 px-2 pb-1.5">
          <SearchInput aria-label={t('Search')} placeholder={t('Search')} value={search} onValueChange={setSearch} className="w-40 min-w-0 shrink sm:w-64" inputClassName="h-7 text-xs" />
          <span className="ms-auto shrink-0 text-xs text-muted-foreground tabular-nums">{peers && (total === 1 ? t('1 peer') : t('{count} peers', { count: total }))}</span>
          <ColumnsMenu {...columnsMenu} small />
        </div>
        {isLoading ? status(t('Loading peers...'))
          : isError && !peers ? status(t('Couldn\'t load peers'))
          : total === 0 ? status(t('No peers connected'))
          : entries.length === 0 ? status(t('Nothing matches'))
          : (
              <div ref={frame} className="relative overflow-x-auto">
                <table className="table-fixed text-xs" style={style}>
                  {colgroup}
                  <ContextMenu>
                  <ContextMenuTrigger asChild>
                  <thead>
                    <tr className="border-b">
                      {fields.map(field => (
                        <th key={field} {...titleProps(field)} aria-sort={ariaSort(picked, field)} className={cn(headCell, titleProps(field).className)}>
                          <SortTitle field={field} sort={picked ?? noSort} onSort={sortBy}>{labels[field]}</SortTitle>{handle(field, labels[field])}
                        </th>
                      ))}
                      <th className={cn(headCell, PINNED_END)}><span className="sr-only">{t('Ban')}</span></th>
                    </tr>
                  </thead>
                  </ContextMenuTrigger>
                  <ColumnsContextMenu {...columnsMenu} />
                  </ContextMenu>
                  <tbody>
                    {entries.map(([id, peer]) => (
                      <PeerRow key={id} id={id} peer={peer} fields={fields}>{banButton(id, peer)}</PeerRow>
                    ))}
                  </tbody>
                </table>
              </div>
          )}
      </section>

      {data && !data.showFlags && entries.length > 0 && (
        <p className="px-2 text-xs text-muted-foreground">{t('To see each peer\'s country, turn on Resolve peer countries in Settings, Advanced.')}</p>
      )}

      {/* Below the list, as Trackers adds trackers. */}
      <AddLinesForm id="new-peers" label={t('Add peers, as IP:port, one per line')} placeholder={'203.0.113.5:6881\n[2001:db8::1]:6881'} value={newPeers} onChange={setNewPeers} onSubmit={add} pending={action.isPending} button={t('Add peers')} className="border-t px-2 pt-3" />
      <ConfirmDialog
        open={banning.open}
        onOpenChange={open => setBanning(now => ({ ...now, open }))}
        title={t('Ban this peer?')}
        message={t('{value} will be banned from every torrent, not only this one. You can undo this under Settings > Connection > Banned peers.', { value: banning.ip })}
        confirmLabel={t('Ban')}
        onConfirm={() => ban(banning.id)}
      />
    </div>
  )
}
