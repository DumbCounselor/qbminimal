import { refusedReason } from '@/hooks/useFileList'
import { confirmAdded, toast } from '@/hooks/use-toast'
import { rememberPlaceForNext } from '@/lib/addDraft'
import { describeAddResult, type AddTorrentOptions } from '@/lib/addTorrent'
import { rememberPath } from '@/lib/recentPaths'
import { t } from '@/i18n'

// Adds search results or RSS articles one after another, says how it went, and returns those that
// weren't added. `add` gives qBittorrent's answer. Before 5.2 that's "Fails." for one it already has.
export async function addEach<T>(items: readonly T[], options: AddTorrentOptions | null, add: (item: T) => Promise<unknown>): Promise<T[]> {
  const refused: T[] = []
  let reason: string | undefined
  for (const item of items) {
    try {
      const answer = describeAddResult(await add(item), 1)
      if (!answer.ok) throw new Error(answer.message)
    } catch (error) {
      refused.push(item)
      reason = refusedReason(error)
    }
  }
  const failed = refused.length
  const added = items.length - failed
  if (added && options) {
    rememberPlaceForNext(options)
    rememberPath(options.savePath)
  }
  if (added) confirmAdded(added === 1 ? t('Added to qBittorrent') : t('{count} torrents added to qBittorrent', { count: added }), added)
  if (failed) toast.error(failed === 1 ? t('Couldn\'t add the torrent') : t('Couldn\'t add {count} torrents', { count: failed }), { description: reason })
  return refused
}
