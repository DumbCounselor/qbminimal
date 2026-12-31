import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { SectionNav } from '@/components/SectionNav'
import { Loader2, Plus, Upload, X } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { FIT_PAGE } from '@/lib/pageScroll'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PageHeader } from '@/components/PageHeader'
import { Field } from './SavePathField'
import { AddOptionFields } from './AddOptionFields'
import { addDraft } from '@/lib/addDraft'
import { rememberPlace } from '@/lib/addPlace'
import { FileListBox } from './FileListBox'
import { refusedReason, useFileList } from '@/hooks/useFileList'
import { Textarea } from '@/components/ui/input'
import { useCategories, useFindTorrent, usePreferences, useWebApiVersion } from '@/hooks/useApi'
import { supportsFeature } from '@/lib/apiVersion'
import { confirmAdded, toast } from '@/hooks/use-toast'
import { hasStatus, qbitClient } from '@/lib/api'
import {
  buildAddParams,
  describeAddResult,
  magnetHash,
  parseLinks,
  type AddTorrentOptions,
} from '@/lib/addTorrent'
import { rememberPath } from '@/lib/recentPaths'
import { hasIncoming, isTorrentFile, onIncoming, takeIncoming } from '@/lib/incoming'
import { holdsTorrent } from '@/lib/torrentFile'
import { isIOS } from '@/lib/platform'
import { submitOnModEnter } from '@/lib/shortcutKeys'
import { TorrentCreator } from './TorrentCreator'
import { useSection } from '@/hooks/useSection'
import { createSignal } from '@/lib/signal'
import { useWhileShown } from '@/hooks/useWhileShown'
import { t } from '@/i18n'

// How long the links have to stay the same before the file list is looked up.
const METADATA_DEBOUNCE_MS = 600

// The form that added something may be closed by the time qBittorrent answers, and another one open.
const draftCleared = createSignal()

// The same file chosen twice is added once. Different ones can share a name and size, such as two download.torrent.
const fileKey = (file: File) => `${file.name}:${file.size}:${file.lastModified}`
const withFiles = (files: File[], more: File[]) => [...files, ...more.filter(file => !files.some(p => fileKey(p) === fileKey(file)))]

// The fields and options for adding torrents, on the Add page and in the dialog the torrent list's
// + button opens. Both share what was entered (lib/addDraft). `onAdded` runs after a success.
function AddTorrentForm({ onAdded }: { onAdded?: () => void }) {
  const whileShown = useWhileShown()
  const queryClient = useQueryClient()
  const findTorrent = useFindTorrent()
  const { data: categories } = useCategories()
  const { data: prefs } = usePreferences()
  const [links, setLinks] = useState(addDraft.current.links)
  const [files, setFiles] = useState<File[]>(addDraft.current.files)
  const [options, setOptions] = useState<AddTorrentOptions>(addDraft.current.options)
  const [showOptions, setShowOptions] = useState(addDraft.current.showOptions)
  const [adding, setAdding] = useState(false)
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { data: webApiVersion } = useWebApiVersion()
  const metadataSupported = supportsFeature(webApiVersion, 'metadata')
  // qBittorrent before 5.1 ignores it.
  const canForce = supportsFeature(webApiVersion, 'addForced')

  const linkList = parseLinks(links)
  const sourceCount = linkList.length + files.length
  // qBittorrent can apply a file choice to one torrent at a time, from a link or a .torrent file.
  const singleSource = linkList.length === 1 && files.length === 0 ? linkList[0] : linkList.length === 0 && files.length === 1 ? files[0] : null
  const sourceKey = typeof singleSource === 'string' ? singleSource : singleSource ? `file:${fileKey(singleSource)}` : null
  const [keptFileList] = useState(addDraft.current)
  const fileList = useFileList({ source: singleSource, sourceKey, kept: keptFileList, delay: METADATA_DEBOUNCE_MS })
  const { active: activeMetadata, chosen } = fileList
  const { metadata, metadataSource, priorities } = fileList.kept

  useEffect(() => {
    addDraft.current = { links, files, options, showOptions, metadata, metadataSource, priorities }
  }, [links, files, options, showOptions, metadata, metadataSource, priorities])

  const clearEntry = () => {
    fileList.clear()
    setLinks('')
    setFiles([])
    setOptions(prev => ({ ...prev, rename: '' }))
    if (fileInputRef.current) fileInputRef.current.value = ''
    // Cleared at once too: the dialog closes after adding, before the effect above would run.
    addDraft.current = { ...addDraft.current, links: '', files: [], options: { ...addDraft.current.options, rename: '' }, metadata: null, metadataSource: null, priorities: [] }
    draftCleared.notify()
  }

  // Clears what was just added. A link or file put in while qBittorrent was still answering stays.
  const clearAdded = (sent: File[]) => {
    const links = addDraft.current.links.split('\n').flatMap(line => (line.trim() ? parseLinks(line).filter(link => !linkList.includes(link)) : [line])).join('\n')
    const left = addDraft.current.files.filter(file => !sent.includes(file))
    if (!links.trim() && !left.length) return clearEntry()
    setLinks(links)
    setFiles(left)
    // The new name was for the torrent just added.
    setOptions(prev => ({ ...prev, rename: '' }))
    addDraft.current = { ...addDraft.current, links, files: left, options: { ...addDraft.current.options, rename: '' } }
    draftCleared.notify()
  }
  useEffect(() => draftCleared.subscribe(() => {
    setLinks(addDraft.current.links)
    setFiles(addDraft.current.files)
    setOptions(addDraft.current.options)
  }), [])

  const addFiles = (list: FileList | null) => {
    const torrents = Array.from(list ?? []).filter(isTorrentFile)
    if (list?.length && torrents.length < list.length) toast.error(t('Only .torrent files can be added'))
    setFiles(prev => withFiles(prev, torrents))
  }

  // Files dropped elsewhere on the page and magnet links opened with the app land here.
  useEffect(() => {
    const take = () => {
      const incoming = takeIncoming()
      if (!incoming.links.length && !incoming.files.length) return
      // Kept at once: a drop outside the dialog closes it for the page, which reads the draft.
      const { links, files } = addDraft.current
      addDraft.current = { ...addDraft.current, links: incoming.links.length ? [links.trim(), ...incoming.links].filter(Boolean).join('\n') : links, files: withFiles(files, incoming.files) }
      setLinks(addDraft.current.links)
      setFiles(addDraft.current.files)
    }
    take()
    return onIncoming(take)
  }, [])

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    addFiles(e.dataTransfer.files)
    dropLinks(e)
  }

  // A link dropped on the form gets a line of its own. The text field would put it where it's let go,
  // in the middle of another link.
  const dropLinks = (e: DragEvent) => {
    const dropped = e.dataTransfer.getData('text/uri-list').split(/\r?\n/).filter(line => line && !line.startsWith('#'))
    // A picture dragged from a page is a file with an address too.
    if (!dropped.length || e.dataTransfer.files.length) return
    e.preventDefault()
    setLinks(now => [now.trimEnd(), ...dropped].filter(Boolean).join('\n'))
  }

  // The hashes of the .torrent files, to name the ones already in the list. Older versions can't tell.
  const fileHashes = async () => {
    if (!files.length || !metadataSupported) return []
    try {
      return (await qbitClient.parseMetadata(files)).flatMap(parsed => (parsed as { hash?: string } | null)?.hash ?? [])
    } catch {
      return []
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (sourceCount === 0) {
      toast.error(t('Add a link or a .torrent file'))
      return
    }
    // A choice of files in a .torrent goes with its hash, which picks up the copy qBittorrent kept. Only then:
    // it keeps none after a restart or a new sign-in, and takes the hash alone for a magnet link without trackers.
    const addByHash = chosen && activeMetadata?.hash && singleSource instanceof File ? activeMetadata.hash : null
    const params = buildAddParams({ ...options, category, forced: canForce && options.forced }, addByHash ? [addByHash] : linkList, sourceCount)
    if (typeof params === 'string') {
      toast.error(params)
      return
    }
    if (fileList.nothingChosen) {
      toast.error(t('Choose at least one file to download'))
      return
    }

    // qBittorrent turns away a torrent it already has, saying only "Conflict", so that's checked first.
    // Not where it takes the trackers of one it has: it does so and still says "Conflict".
    const sourceHashes = [
      ...(activeMetadata?.hash ? [activeMetadata.hash] : []),
      ...linkList.map(magnetHash).filter((hash): hash is string => !!hash),
    ]
    const existing = [...new Set(sourceHashes)].flatMap(hash => findTorrent(hash) ?? [])
    if (!prefs?.merge_trackers && existing.length && existing.length === sourceCount) {
      toast.error(t('Already in your list'), { description: existing.join(', ') })
      return
    }

    setAdding(true)
    try {
      // qBittorrent adds file after file and gives up at the first it can't read, saying nothing of those
      // before it. So broken ones stay here, and only the others go.
      const readable = files.length && sourceCount > 1 ? await Promise.all(files.map(async file => holdsTorrent(new Uint8Array(await file.arrayBuffer())))) : files.map(() => true)
      const sent = files.filter((_, i) => readable[i])
      const broken = files.filter((_, i) => !readable[i])
      const sentCount = sourceCount - broken.length
      if (broken.length) toast.error(t('Couldn\'t read the .torrent file'), { description: broken.map(file => file.name).join(', ') })
      if (!sentCount) return
      const result = await fileList.send(chosen => qbitClient.addTorrents(params, addByHash ? [] : sent, chosen))
      const { ok, message, added } = describeAddResult(result, sentCount)
      if (ok) {
        if (added) confirmAdded(message, added)
        else toast.success(message)
        rememberPlace({ ...options, category })
        rememberPath(options.savePath)
        clearAdded(sent)
        if (onAdded && !broken.length) whileShown(onAdded)
      } else {
        toast.error(message)
      }
      // With it, a new category or tag. For a link they come later, and useMainData notices.
      for (const key of ['torrents', 'categories', 'tags']) void queryClient.invalidateQueries({ queryKey: [key] })
    } catch (error) {
      // 409 means qBittorrent added none of them, mostly because it already has them.
      const refused = hasStatus(error, 409) ? [...sourceHashes, ...await fileHashes()] : []
      const known = [...new Set(refused)].flatMap(hash => findTorrent(hash) ?? [])
      if (known.length) {
        toast.error(t('Already in your list'), { description: known.join(', ') })
        return
      }
      toast.error(t('Couldn\'t add the torrent'), { description: refusedReason(error) })
    } finally {
      setAdding(false)
    }
  }

  // A remembered category deleted since is left out, rather than sent to qBittorrent.
  const category = categories && !Object.hasOwn(categories, options.category) ? '' : options.category

  return (
          <form onSubmit={submit} className="flex min-h-0 flex-col gap-4">
            <Field label={t('Magnet or torrent links, one per line')} htmlFor="add-links">
              <div className="relative">
                {/* Its own × below also clears the chosen files, so the field's is left out. */}
                <Textarea
                  id="add-links"
                  clearable={false}
                  rows={3}
                  value={links}
                  onChange={(e) => setLinks(e.target.value)}
                  onDrop={dropLinks}
                  onKeyDown={submitOnModEnter}
                  placeholder={t('magnet:?xt=...')}
                  className="pe-9 text-sm"
                />
                {sourceCount > 0 && (
                  // Clears the links and files, which otherwise stay while other pages are open.
                  <Button type="button" variant="ghost" size="icon" className="absolute end-1 top-1 size-7 text-muted-foreground" aria-label={t('Clear links and files')} title={t('Clear links and files')} onClick={clearEntry}>
                    <X className="size-4" />
                  </Button>
                )}
              </div>
            </Field>

            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`space-y-2 rounded-md border border-dashed p-3 text-sm ${dragging ? 'border-primary bg-muted' : ''}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" className="h-auto min-h-8 max-w-full whitespace-normal" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="me-2 size-4" />
                  {t('Choose .torrent files')}
                </Button>
                <span className="text-xs text-muted-foreground max-sm:hidden">{t('or drop them here')}</span>
                {/* iOS Files can grey out every torrent with an accept filter. addFiles checks the extension. */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={isIOS() ? undefined : '.torrent,application/x-bittorrent'}
                  multiple
                  className="hidden"
                  aria-label={t('Torrent files')}
                  onChange={(e) => {
                    addFiles(e.currentTarget.files)
                    // Let the same file be picked again after removing it.
                    e.currentTarget.value = ''
                  }}
                />
              </div>
              {files.length > 0 && (
                <ul className="space-y-1">
                  {files.map(file => (
                    <li key={fileKey(file)} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate" title={file.name}>{file.name}</span>
                      <Button type="button" variant="ghost" size="icon" className="size-6" aria-label={t('Remove {name}', { name: file.name })} onClick={() => setFiles(prev => prev.filter(f => f !== file))}>
                        <X className="size-3" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {singleSource && (
              // The part of the form that gives way so the whole form fits the window. It scrolls as
              // one, so a long torrent name scrolls away with the files instead of crowding them out;
              // with the list open it keeps 10rem when the window is short, and without one its whole height.
              <FileListBox list={fileList} className="min-h-0 overflow-y-auto not-has-[[role=list]]:shrink-0 has-[[role=list]]:min-h-40" />
            )}

            <AddOptionFields id="add" options={{ ...options, category }} onChange={setOptions} count={sourceCount} open={showOptions} onOpenChange={setShowOptions} />

            {/* Enter adds a line for another link, so Ctrl or ⌘ and Enter adds them. */}
            <Button type="submit" className="w-full" disabled={adding} title={t('Ctrl or ⌘ and Enter')}>
              {adding ? <Loader2 className="me-2 size-4 animate-spin" /> : <Plus />}
              {sourceCount > 1 ? t('Add {sourceCount} torrents', { sourceCount }) : t('Add torrent')}
            </Button>
          </form>
  )
}

// The two parts of the page, picked like the RSS and Settings sections.
const SECTIONS = [
  { id: 'add', get title() { return t('Add torrents') } },
  { id: 'create', get title() { return t('Create a torrent') } },
] as const

export function AddTorrentView() {
  const [section, setSection] = useSection('add.section', SECTIONS)
  // A dropped file or opened link shows in its form, also when Create a torrent was open.
  useEffect(() => {
    if (hasIncoming()) setSection('add')
    return onIncoming(() => setSection('add'))
  }, [setSection])
  return (
    <div className={section === 'add' ? FIT_PAGE : 'space-y-4'}>
      <PageHeader title={t('Add')} />
      <SectionNav label={t('Add sections')} sections={SECTIONS} current={section} onChange={setSection} className="max-sm:-mx-2" />
      {section === 'add' ? (
        // Held to the window, so an opened file list scrolls inside the form instead of the page.
        <Card className="min-h-0">
          <CardContent className="flex min-h-0 flex-col overflow-y-auto">
            <AddTorrentForm />
          </CardContent>
        </Card>
      ) : <TorrentCreator />}
    </div>
  )
}

// The same form over the torrent list, without creating torrents, closing once they're added.
export function AddTorrentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="flex max-h-[90dvh] flex-col sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('Add torrents')}</DialogTitle>
        </DialogHeader>
        {/* As on the page: an opened file list scrolls, the rest of the form stays in sight. */}
        <div className="-mx-1 flex min-h-0 flex-col overflow-y-auto px-1">
          {open && <AddTorrentForm onAdded={() => onOpenChange(false)} />}
        </div>
      </DialogContent>
    </Dialog>
  )
}
