import { useState, type FormEvent, type ReactNode } from 'react'
import { Loader2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useApiFeature, useCategories } from '@/hooks/useApi'
import { useRemembered } from '@/hooks/useRemembered'
import { lastPlace } from '@/lib/addPlace'
import { DEFAULT_ADD_OPTIONS, type AddTorrentOptions } from '@/lib/addTorrent'
import { toast } from '@/hooks/use-toast'
import { useFileList, type FileList } from '@/hooks/useFileList'
import { AddOptionFields } from './AddOptionFields'
import { FileListBox } from './FileListBox'
import { t } from '@/i18n'

interface AskToAddProps {
  busy: boolean
  // Off where qBittorrent takes no options, and adds them with its default settings.
  takesOptions?: boolean
  onClose: () => void
  // The one link being added, whose files can be chosen, and the search plugin that downloads it.
  link?: string
  downloader?: string
  // Without options where qBittorrent takes none. `fileList` is there once the link's files are known.
  onAdd: (options: AddTorrentOptions | null, fileList: FileList | null) => void
  // What is being added, and more about it, such as its size.
  names: string[]
  children?: ReactNode
}

// Asks before adding search results or RSS articles, with the Add page's file list and options. The
// category and folder start as the last ones used, here or on the Add page. The other options stay as
// they were set here until a reload, as on the Add page.
export function AskToAddDialog({ open, onClose, ...props }: AskToAddProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(open) => !open && onClose()}>
      {open && <Contents {...props} />}
    </Dialog>
  )
}

function Contents({ names, busy, takesOptions = true, link, downloader, onAdd, children }: Omit<AskToAddProps, 'onClose'>) {
  const count = names.length
  const { data: categories } = useCategories()
  const canForce = useApiFeature('addForced')
  const [more, setMore] = useRemembered<AddTorrentOptions>('ask-to-add.options', DEFAULT_ADD_OPTIONS)
  const [showMore, setShowMore] = useRemembered('ask-to-add.more', false)
  // Only for this one: the place is remembered once it's used, and a new name belongs to one torrent.
  const [own, setOwn] = useState(() => ({ ...lastPlace(), rename: '' }))
  const options = { ...more, ...own }
  const change = (next: (options: AddTorrentOptions) => AddTorrentOptions) => {
    const changed = next(options)
    setMore(changed)
    setOwn({ savePath: changed.savePath, category: changed.category, rename: changed.rename })
  }
  // A remembered category deleted since is left out, rather than sent to qBittorrent.
  const category = categories && !Object.hasOwn(categories, options.category) ? '' : options.category
  // A plugin's own kind of link is nothing qBittorrent could look up.
  const source = takesOptions && link && /^(magnet|https?|ftp):/i.test(link) ? link : null
  const fileList = useFileList({ source, sourceKey: source, downloader, delay: 0 })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (fileList.nothingChosen) {
      toast.error(t('Choose at least one file to download'))
      return
    }
    onAdd(takesOptions ? { ...options, savePath: options.savePath.trim(), category, forced: canForce && options.forced } : null, fileList.active && fileList)
  }
  return (
    // It starts on the dialog itself, not on the category, so Enter adds right away. On low screens
    // the names and fields scroll, and the buttons stay in sight.
    <DialogContent {...(takesOptions && { 'aria-describedby': undefined })} className="flex max-h-[90dvh] flex-col" onOpenAutoFocus={(event) => { event.preventDefault(); (event.currentTarget as HTMLElement).focus() }}>
      <DialogHeader>
        <DialogTitle>{count > 1 ? t('Add {count} torrents?', { count }) : t('Add this torrent?')}</DialogTitle>
        {!takesOptions && <DialogDescription>{t('qBittorrent downloads it with your default settings.')}</DialogDescription>}
      </DialogHeader>
      <form onSubmit={submit} className="flex min-h-0 flex-col gap-4">
        {/* Room at the sides for the fields' focus rings, which scrolling would cut off. */}
        <div className="-mx-1 flex min-h-0 flex-col gap-3 overflow-y-auto px-1 pb-1">
          <div className="min-w-0 space-y-1 text-sm">
            {count === 1 ? <p className="font-medium wrap-anywhere"><bdi>{names[0]}</bdi></p> : (
              // One line each, clipped where the window is too narrow; hovering gives the whole name.
              <ul className="max-h-32 space-y-1 overflow-y-auto">
                {names.map((name, i) => <li key={i} className="truncate" title={name}><bdi>{name}</bdi></li>)}
              </ul>
            )}
            {children}
          </div>
          {takesOptions && (
            <>
              {source && fileList.supported && <FileListBox list={fileList} />}
              <AddOptionFields id="ask" options={{ ...options, category }} onChange={change} count={count} open={showMore} onOpenChange={setShowMore} />
            </>
          )}
        </div>
        {/* In the footer, where Enter anywhere in the dialog finds it. */}
        <DialogFooter>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? <Loader2 className="me-2 size-4 animate-spin" /> : <Plus />}
            {count > 1 ? t('Add {sourceCount} torrents', { sourceCount: count }) : t('Add torrent')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
