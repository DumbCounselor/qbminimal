import { WorkIcon } from '@/components/WorkIcon'
import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Check, ChevronRight, Download, File, Folder, Pencil, Replace, SquareMinus, SquarePlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect } from '@/components/NativeSelect'
import { Input } from '@/components/ui/input'
import { useApiFeature, useSetFilePriority, useTorrentAction, useTorrentFiles } from '@/hooks/useApi'
import { reportFailure, toast } from '@/hooks/use-toast'
import { qbitClient } from '@/lib/api'
import { getFileDownloadUrl } from '@/lib/fileDownloads'
import { getNameProblem, getRenamedPath, pathInFolder } from '@/lib/filePaths'
import { availabilityOf, buildFileTree, filterFileTree, folderPaths, progressOf, remainingOf, sizeOf, sortFileTree, visibleRows, type FileRow, type FileSortField, type FileTreeNode } from '@/lib/fileTree'
import { disguiseFiles, useIncognito } from '@/lib/incognito'
import { CopyButton } from '@/components/CopyButton'
import { WindowedRows } from '@/components/WindowedRows'
import { SearchInput } from '@/components/SearchInput'
import { MultiRenameDialog } from './MultiRenameDialog'
import { ColumnsContextMenu, ColumnsMenu } from '@/components/ColumnMenuItems'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { useDetailsColumns, useDetailsTable } from '@/hooks/useDetailsTable'
import { ariaSort, nextSort, SortTitle, titleWidths, type ListSort } from './DetailsSort'
import { formatBytes, wholePercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { TorrentFile } from '@/types'
import { perLanguage, t } from '@/i18n'

const INDENT = 16
// Names from A, folders first, until another order is picked.
const DEFAULT_SORT: ListSort<FileSortField> = { field: 'name', descending: false }
const FIELDS: FileSortField[] = ['name', 'progress', 'size', 'remaining', 'priority', 'availability']
// In rem; the name takes the room the others leave.
const WIDTHS = { progress: 13, size: 7, remaining: 7, priority: 11, availability: 7 }
// Shown only once chosen.
const EXTRA_COLUMNS: FileSortField[] = ['remaining', 'availability']
const CELL = 'min-w-0 px-2'

// qBittorrent's file priorities, as its own file list offers them.
const PRIORITIES = perLanguage((): [number, string][] => [[0, t("Don't download")], [1, t('Normal')], [6, t('High')], [7, t('Maximum')]])
const MIXED = -1

// Finished files can be saved straight from qBittorrent 5.3. Otherwise the button explains why not.
function DownloadLink({ hash, file, canServe }: { hash: string; file: TorrentFile; canServe: boolean }) {
  const reason = !canServe ? t('Downloading files needs qBittorrent 5.3 or newer.') : file.progress < 1 ? t('This file isn\'t fully downloaded yet.') : null
  if (reason) {
    // A disabled button ignores the pointer, so the wrapper carries the tooltip.
    return (
      <span className="inline-flex cursor-not-allowed" title={reason} onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" size="icon" className="size-6" disabled aria-label={t('Download {name}: {reason}', { name: file.name, reason })}><Download className="size-3" /></Button>
      </span>
    )
  }
  return (
    <Button variant="ghost" size="icon" tone="blue" className="size-6" asChild>
      <a href={getFileDownloadUrl(hash, file.index)} download={file.name.split('/').pop()} target="_blank" rel="noopener" title={t('Download')} aria-label={t('Download {name}', { name: file.name })} onClick={(e) => e.stopPropagation()}>
        <Download className="size-3" />
      </a>
    </Button>
  )
}

// A bar and the whole percent, rounded down so only a finished file reads 100%.
function ProgressCell({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn('flex items-center gap-1.5', className)}>
      <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-secondary">
        <span className="block h-full bg-primary" style={{ width: `${Math.min(1, Math.max(0, value)) * 100}%` }} />
      </span>
      <span className="w-9 shrink-0 text-end text-muted-foreground">{wholePercent(value)}%</span>
    </span>
  )
}

function RenameRow({ path, depth, onSave, onCancel }: { path: string; depth: number; onSave: (name: string) => Promise<boolean>; onCancel: () => void }) {
  const current = path.split('/').pop() ?? path
  const [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim()
    const problem = getNameProblem(name)
    if (problem) return void toast.error(problem)
    if (name === current) return onCancel()
    setBusy(true)
    if (!(await onSave(name))) setBusy(false)
  }
  return (
    <form onSubmit={submit} className="flex items-center gap-2 px-2 py-1" style={{ paddingInlineStart: 8 + depth * INDENT }}>
      {/* Wide enough for a long name, not the whole row. */}
      <Input name="name" defaultValue={current} autoFocus required aria-label={t('New name for {current}', { current })} wrapperClassName="max-w-md" className="h-7 text-xs" />
      <Button type="submit" size="sm" variant="outline" className="h-7 text-xs" disabled={busy}><WorkIcon busy={busy} icon={Check} />{t('Save')}</Button>
      <Button type="button" size="sm" variant="ghost" className="h-7 rounded-full text-xs" onClick={onCancel}>{t('Cancel')}</Button>
    </form>
  )
}

// The torrent's files as folders and files, like qBittorrent's own list: the box beside each one
// downloads it or not, a folder's box everything inside it, and the priority sets how soon. Tapping
// a folder's row opens or closes it.
export function TorrentContentTab({ hash, folder, finished = false }: { hash: string; folder?: string; finished?: boolean }) {
  const { data: files, isLoading, isError } = useTorrentFiles(hash, finished)
  const setPriority = useSetFilePriority(hash)
  const action = useTorrentAction()
  const canServe = useApiFeature('fileDownload')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [multiRename, setMultiRename] = useState(false)
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const [search, setSearchText] = useState('')
  // Folders closed among what a search found; each search starts with all of them open.
  const [closedFound, setClosedFound] = useState<Set<string>>(new Set())
  const setSearch = (text: string) => {
    setSearchText(text)
    setClosedFound(new Set())
  }
  // Names from A until a column is picked; the titles mark only an order picked.
  const table = useDetailsTable<FileSortField>('content', FIELDS, EXTRA_COLUMNS)
  const { sort: picked, setSort: setPicked } = table
  const labels: Record<FileSortField, string> = { name: t('Name'), progress: t('Progress'), size: t('Size'), remaining: t('Remaining'), priority: t('Priority'), availability: t('Availability') }
  const fields = table.shown
  const columnsMenu = table.columnsMenu(labels, 'name')
  const { frame, handle, titleProps, style, grid } = useDetailsColumns(table, titleWidths(fields, labels, WIDTHS, 11), '0rem', '14rem')
  const sort = picked ?? DEFAULT_SORT
  const noSort = { field: '' as FileSortField, descending: false }
  const sortBy = (field: FileSortField) => setPicked(nextSort(picked ?? noSort, field, field !== 'name'))
  // In incognito mode the names are made up, so renaming, which works from them, is off.
  const incognito = useIncognito()
  const fullTree = useMemo(() => buildFileTree(incognito ? disguiseFiles(files ?? [], hash) : files ?? []), [files, incognito, hash])

  const prioritize = (indexes: number[], priority: number) =>
    setPriority.mutateAsync({ ids: indexes, priority }).catch((e) => reportFailure(t('Couldn\'t change which files download'), e))
  const priorityOf = useMemo(() => new Map((files ?? []).map(file => [file.index, file.priority])), [files])
  // Searched, then sorted inside each folder. While searching, the folders leading to a match open.
  const searching = search.trim() !== ''
  // A folder's priority, when all its files share one.
  const folderPriority = useCallback((indexes: number[]) => {
    const values = new Set(indexes.map(index => priorityOf.get(index) ?? 1))
    return values.size === 1 ? [...values][0] : MIXED
  }, [priorityOf])
  const tree = useMemo(
    () => sortFileTree(filterFileTree(fullTree, search), sort.field, sort.descending, node => (node.kind === 'file' ? node.file.priority : folderPriority(node.indexes))),
    [fullTree, search, sort.field, sort.descending, folderPriority],
  )
  const [shut, setShut] = searching ? [closedFound, setClosedFound] : [closed, setClosed]
  const rows = useMemo(() => visibleRows(tree, path => !shut.has(path)), [tree, shut])
  const allFolders = useMemo(() => folderPaths(tree), [tree])
  // Counted among the rows there are: a renamed or deleted folder's old path is still in the set.
  const allOpen = !allFolders.some(path => shut.has(path))
  const toggleAll = () => setShut(allOpen ? new Set(allFolders) : new Set())
  const prioritySelect = (name: string, value: number, indexes: number[]) => (
    <NativeSelect
      aria-label={t('Priority of {name}', { name })}
      className={cn('h-7 w-full px-1.5 text-xs', value === 0 && 'text-muted-foreground')}
      value={value}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => void prioritize(indexes, Number(e.target.value))}
    >
      {value === MIXED && <option value={MIXED} disabled>{t('Mixed')}</option>}
      {PRIORITIES().map(([priority, label]) => <option key={priority} value={priority}>{label}</option>)}
    </NativeSelect>
  )
  const wantBox = (name: string, state: boolean | 'indeterminate', indexes: number[]) => (
    <Checkbox
      aria-label={t('Download {name}', { name })}
      checked={state}
      onClick={(e) => e.stopPropagation()}
      onCheckedChange={(checked) => void prioritize(indexes, checked === true ? 1 : 0)}
    />
  )

  const rename = (node: FileTreeNode, name: string) => {
    const newPath = getRenamedPath(node.path, name)
    return action.mutateAsync({
      work: () => (node.kind === 'file' ? qbitClient.renameFile(hash, node.path, newPath) : qbitClient.renameFolder(hash, node.path, newPath)),
      failed: node.kind === 'file' ? t('Failed to rename file') : t('Failed to rename folder'),
    }).then(() => { setRenaming(current => (current === node.path ? null : current)); toast.success(t('Renamed')); return true }, () => false)
  }

  const toggleOpen = (path: string) => setShut(current => {
    const next = new Set(current)
    if (next.has(path)) next.delete(path)
    else next.add(path)
    return next
  })

  const renameButton = (node: FileTreeNode) => (
    <Button type="button" variant="ghost" size="icon" className="size-6" disabled={incognito} aria-label={t('Rename {name}', { name: node.name })} title={incognito ? t('Renaming is off in incognito mode') : t('Rename')} onClick={(e) => { e.stopPropagation(); setRenaming(node.path) }}>
      <Pencil className="size-3" />
    </Button>
  )

  // Copies where the file or folder is on qBittorrent's machine.
  const copyPath = (node: FileTreeNode) => (
    <span className="inline-flex" onClick={(e) => e.stopPropagation()}>
      <CopyButton text={pathInFolder(folder, node.path)} label={t('Path')} className="size-6" iconClassName="size-3" />
    </span>
  )

  // Right after the name: rename, copy its path, and for a file download.
  const nameButtons = (node: FileTreeNode, download?: ReactNode) => (
    <span className="ms-1 inline-flex align-middle font-normal">
      {renameButton(node)}
      {copyPath(node)}
      {download}
    </span>
  )

  const render = ({ node, depth, open }: FileRow) => {
    if (renaming === node.path) return <RenameRow key={node.path} path={node.path} depth={depth} onSave={name => rename(node, name)} onCancel={() => setRenaming(null)} />
    const pad = { paddingInlineStart: 8 + depth * INDENT }
    const file = node.kind === 'file' ? node.file : null
    const indexes = file ? [file.index] : node.kind === 'folder' ? node.indexes : []
    const wanted = node.kind === 'file' ? node.file.priority > 0 : node.wanted === 'all' ? true : node.wanted === 'some' ? 'indeterminate' : false
    const priority = file ? file.priority : folderPriority(indexes)
    const progress = progressOf(node)
    const size = sizeOf(node)
    const availability = availabilityOf(node)
    const download = file ? <DownloadLink hash={hash} file={file} canServe={canServe} /> : undefined
    const name = (
      <>
        {wantBox(node.name, wanted, indexes)}
        {file ? <File className="size-4 shrink-0 text-muted-foreground" /> : (
          <>
            {/* Only the arrow opens or closes the folder, so a click elsewhere on the row does nothing by accident. */}
            <button type="button" className="tap-area rounded p-0.5 hover:bg-muted" aria-label={open ? t('Collapse {name}', { name: node.name }) : t('Expand {name}', { name: node.name })} aria-expanded={open} onClick={(e) => { e.stopPropagation(); toggleOpen(node.path) }}>
              <ChevronRight className={cn('size-3.5 transition-transform', open ? 'rotate-90' : 'rtl:rotate-180')} />
            </button>
            <Folder className="size-4 shrink-0 text-muted-foreground" />
          </>
        )}
        <div className="min-w-0 flex-1">
          {/* Names wrap rather than being cut off, so long ones can still be read. */}
          <span className="block wrap-anywhere">{node.name}{nameButtons(node, download)}</span>
        </div>
      </>
    )
    const cells: Record<FileSortField, ReactNode> = {
      name: <div key="name" className={cn(CELL, 'flex items-center gap-2', !file && 'font-medium')} style={pad}>{name}</div>,
      progress: <div key="progress" className={cn(CELL, 'tabular-nums')}><ProgressCell value={progress} /></div>,
      size: <div key="size" className={cn(CELL, 'truncate text-muted-foreground tabular-nums')}>{formatBytes(size)}</div>,
      remaining: <div key="remaining" className={cn(CELL, 'truncate text-muted-foreground tabular-nums')}>{formatBytes(remainingOf(node))}</div>,
      availability: <div key="availability" className={cn(CELL, 'truncate text-muted-foreground tabular-nums')}>{availability < 0 ? '-' : `${wholePercent(availability * 10) / 10}%`}</div>,
      priority: <div key="priority" className={CELL}>{prioritySelect(node.name, priority, indexes)}</div>,
    }
    return <div key={node.path} data-row className="grid items-center py-1 text-xs hover:bg-muted/50" style={{ gridTemplateColumns: grid }}>{fields.map(field => cells[field])}</div>
  }

  const all = files ?? []
  const bytes = (list: TorrentFile[]) => formatBytes(list.reduce((sum, file) => sum + file.size, 0))

  const titleCell = 'text-xs font-medium tracking-wide text-muted-foreground uppercase'

  const toggle = allFolders.length > 0 && (
    <Button type="button" variant="ghost" size="icon" className="-my-1 size-6 shrink-0 text-muted-foreground" aria-label={allOpen ? t('Collapse all') : t('Expand all')} title={allOpen ? t('Collapse all') : t('Expand all')} onClick={toggleAll}>
      {allOpen ? <SquareMinus className="size-3.5" /> : <SquarePlus className="size-3.5" />}
    </Button>
  )
  const status = (text: string) => <p className="py-8 text-center text-xs text-muted-foreground">{text}</p>
  const list = isLoading ? status(t('Loading files...'))
    : isError && !files ? status(t('Couldn\'t load files'))
    : fullTree.length === 0 ? status(t('No files yet'))
    : tree.length === 0 ? status(t('Nothing matches'))
    : <WindowedRows rows={rows} render={render} />

  return (
    <div className="@container flex min-h-0 flex-1 flex-col pt-1">
      {/* The search, how many files there are and their size, and the sorting, on one row. */}
      <div className="flex items-center gap-2 px-2 pb-1.5">
        <SearchInput aria-label={t('Search')} placeholder={t('Search')} value={search} onValueChange={setSearch} className="max-w-40 min-w-20 flex-1 basis-20 sm:max-w-64" inputClassName="h-7 text-xs" />
        <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" disabled={incognito || !all.length} aria-label={t('Rename files')} title={incognito ? t('Renaming is off in incognito mode') : t('Rename files')} onClick={() => setMultiRename(true)}>
          <Replace className="size-3.5" />
        </Button>
        <span className="ms-auto min-w-0 truncate text-xs text-muted-foreground tabular-nums">
          {files && (all.length === 1 ? t('1 file ({size})', { size: bytes(all) }) : t('{count} files ({size})', { count: all.length, size: bytes(all) }))}
        </span>
        <ColumnsMenu {...columnsMenu} small />
      </div>
      {/* Scrolls both ways, once the columns are wider than the panel; the titles stay at its top. */}
        <div ref={frame} className="relative min-h-0 flex-1 overflow-auto pb-[calc(0.25rem+var(--details-end,0px))]">
          <div data-columns style={style}>
            <ContextMenu>
            <ContextMenuTrigger asChild>
            <div role="table" aria-label={t('Columns')} className="sticky top-0 z-10 grid border-b bg-card" style={{ gridTemplateColumns: grid }}>
              {/* Screen readers only read a title's sort order inside a table's row. */}
              <div role="row" className="contents">
              {fields.map(field => (
                <div key={field} {...titleProps(field)} role="columnheader" aria-sort={ariaSort(picked, field)} className={cn(CELL, 'relative flex items-center gap-2 py-1', titleCell, titleProps(field).className)}>
                  {/* Opens or closes every folder, before the Name title. */}
                  {field === 'name' && toggle}
                  <SortTitle field={field} sort={picked ?? noSort} onSort={sortBy}>{labels[field]}</SortTitle>
                  {handle(field, labels[field])}
                </div>
              ))}
              </div>
            </div>
            </ContextMenuTrigger>
            <ColumnsContextMenu {...columnsMenu} />
            </ContextMenu>
            {list}
          </div>
        </div>
      {/* Only while open: it works out every file's name again with each refresh. */}
      {multiRename && <MultiRenameDialog hash={hash} files={all} open onOpenChange={setMultiRename} />}
    </div>
  )
}
