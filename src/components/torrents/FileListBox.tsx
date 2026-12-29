import { FileDown, ListChecks, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { FileList } from '@/hooks/useFileList'
import { isMagnet } from '@/lib/searchFilters'
import { cn } from '@/lib/utils'
import { TorrentFilePicker } from './TorrentFilePicker'
import { t } from '@/i18n'

// The files of a torrent about to be added: being looked up, or listed to choose from.
export function FileListBox({ list, className }: { list: FileList; className?: string }) {
  const magnet = typeof list.source === 'string' && isMagnet(list.source)
  return (
    <div className={cn('relative flex flex-col gap-2 rounded-md border p-3 text-sm', className)}>
      {!list.active ? (
        <div className="flex flex-wrap items-center gap-2" aria-live="polite">
          {list.fetching ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              <span>{t('Getting file list...')}</span>
              <Button type="button" size="sm" variant="ghost" onClick={list.stop}>{t('Cancel')}</Button>
              {magnet && <span className="w-full text-xs text-muted-foreground">{t('A magnet link needs peers to share the file list.')}</span>}
            </>
          ) : (
            <>
              {list.error && <span className="text-xs text-destructive">{list.error}</span>}
              <Button type="button" size="sm" variant="outline" onClick={list.fetch}>
                {list.error ? <RefreshCw /> : <ListChecks />}
                {list.error ? t('Retry') : t('Choose files first')}
              </Button>
              {!list.error && <span className="text-xs text-muted-foreground">{magnet ? t('Optional. Magnet links need peers to share the list.') : t('Optional.')}</span>}
            </>
          )}
        </div>
      ) : (
        <>
          {/* A link's .torrent, now that qBittorrent has it, to keep or share. */}
          {typeof list.source === 'string' && (
            <Button type="button" size="sm" variant="outline" className="self-start" onClick={list.saveTorrentFile}><FileDown />{t('Save .torrent file')}</Button>
          )}
          <TorrentFilePicker metadata={list.active} priorities={list.priorities} onChange={list.setPriorities} />
        </>
      )}
    </div>
  )
}
