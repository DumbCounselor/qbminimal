import { isQueued } from '@/lib/torrentState'
import { t } from '@/i18n'

// A waiting torrent's place in the queue, after its status, as in qui.
export function QueuePosition({ torrent }: { torrent: { state: string; priority: number } }) {
  if (!isQueued(torrent.state) || !(torrent.priority > 0)) return null
  return <span className="ms-1 shrink-0 text-xs text-muted-foreground tabular-nums" title={`${t('Queue')}: ${torrent.priority}`}><bdi>#{torrent.priority}</bdi></span>
}
