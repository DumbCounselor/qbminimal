import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { FileList } from '@/hooks/useFileList'
import { toast } from '@/hooks/use-toast'
import { buildAddParams, type AddTorrentOptions } from '@/lib/addTorrent'
import { qbitClient } from '@/lib/api'
import { addEach } from './addEach'

// Adds torrents found elsewhere (search results, RSS articles), asked about first in AskToAddDialog.
export function useAddFound<T>({ sourceOf, onAdded }: {
  // Its link, the search plugin that found it, and what qBittorrent calls that plugin as a downloader.
  sourceOf: (item: T) => { link: string; plugin?: string; downloader?: string }
  onAdded: (items: T[]) => void
}) {
  const queryClient = useQueryClient()
  // Those asked about: one from its own button, or the ticked ones.
  const [adding, setAdding] = useState<T[] | null>(null)
  const [busy, setBusy] = useState(false)

  const add = async (options: AddTorrentOptions | null, fileList: FileList | null) => {
    if (!adding) return
    const asked = adding
    const params = options ? buildAddParams(options, [], asked.length) : {}
    if (typeof params === 'string') {
      toast.error(params)
      return
    }
    setBusy(true)
    const refused = await addEach(asked, options, item => {
      const { link, plugin, downloader } = sourceOf(item)
      // As qBittorrent's own search does: the plugin fetches the .torrent itself when it can, for
      // sites that need its login. With an option chosen, or the file list read, it goes through
      // torrents/add, which hands it to the plugin.
      if (plugin && !fileList && !Object.keys(params).length) return qbitClient.downloadSearchTorrent(link, plugin)
      const send = (chosen?: number[]) => qbitClient.addTorrents({ ...params, urls: link, ...(downloader && { downloader }) }, [], chosen)
      return fileList ? fileList.send(send) : send()
    })
    setBusy(false)
    if (refused.length === asked.length) return
    void queryClient.invalidateQueries({ queryKey: ['torrents'] })
    // The dialog stays for another try with only those that failed: the others are in already. Unless
    // it was closed while qBittorrent answered, and asks about others by now.
    if (!refused.length) setAdding(current => (current === asked ? null : current))
    else setAdding(current => (current === asked || !current ? refused : current))
    // Only those added: others may be ticked by then.
    onAdded(asked.filter(item => !refused.includes(item)))
  }

  return { adding, busy, ask: setAdding, close: useCallback(() => setAdding(null), []), add }
}
