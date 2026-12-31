import { AskToAddDialog } from '@/components/torrents/AskToAddDialog'
import { useApiFeature } from '@/hooks/useApi'
import type { AddTorrentOptions } from '@/lib/addTorrent'
import type { FileList } from '@/hooks/useFileList'
import { countText, downloaderOf, isMagnet, sizeText } from '@/lib/searchFilters'
import type { SearchResult } from '@/types'
import { t } from '@/i18n'

interface AddResultsDialogProps {
  // The results asked about, or null while closed.
  adding: SearchResult[] | null
  busy: boolean
  onClose: () => void
  // Without options where qBittorrent takes none.
  onAdd: (options: AddTorrentOptions | null, fileList: FileList | null) => void
}

export function AddResultsDialog({ adding, busy, onClose, onAdd }: AddResultsDialogProps) {
  // Before 5.2, qBittorrent takes no options for what a plugin downloads.
  const throughPlugins = useApiFeature('searchDownloader')
  const results = adding ?? []
  const takesOptions = throughPlugins || results.every(result => !result.engineName || isMagnet(result.fileUrl))
  const single = results.length === 1 ? results[0] : undefined
  return (
    <AskToAddDialog open={!!adding} names={results.map(result => result.fileName)} busy={busy} takesOptions={takesOptions} onClose={onClose} link={single?.fileUrl} downloader={single && downloaderOf(single)} onAdd={onAdd}>
      <p className="text-muted-foreground">
        <bdi>{sizeText(results.some(result => result.fileSize < 0) ? -1 : results.reduce((sum, result) => sum + result.fileSize, 0))}</bdi>
        {single && <> · {t('{seeds} seeds · {leeches} leeches', { seeds: countText(single.nbSeeders), leeches: countText(single.nbLeechers) })}</>}
      </p>
    </AskToAddDialog>
  )
}
