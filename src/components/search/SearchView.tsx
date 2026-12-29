import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { useRemembered } from '@/hooks/useRemembered'
import { Eraser, Loader2, PanelRight, Search, X } from 'lucide-react'
import { useAddFound } from '@/components/torrents/useAddFound'
import { useFoundSelection } from '@/components/torrents/useFoundSelection'
import { Button } from '@/components/ui/button'
import { SearchInput } from '@/components/SearchInput'
import { PageHeader } from '@/components/PageHeader'
import { FilterLayout } from '@/components/FilterSidebarParts'
import { usePrefetchQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchPlugins } from '@/hooks/useApi'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useSearchJob } from '@/hooks/useSearchJob'
import { reportFailure } from '@/hooks/use-toast'
import { qbitClient } from '@/lib/api'
import { activeCount, withFilter, type ColumnFilter, type ColumnFilters } from '@/lib/columnFilters'
import { searchFilterTargets } from '@/lib/searchFilters'
import type { SavedSearch } from '@/lib/searchPatterns'
import { readStored, writeStored } from '@/lib/storage'
import type { SearchResult } from '@/types'
import { AddResultsDialog } from './AddResultsDialog'
import { SearchPluginsDialog } from './SearchPluginsDialog'
import { SearchResults } from './SearchResults'
import { downloaderOf, resultKey } from '@/lib/searchFilters'
import { SAVED_SEARCHES } from '@/lib/savedSearchesQuery'
import { SearchSidebar } from './SearchSidebar'
import { EmptyNote } from '@/components/EmptyNote'
import { t } from '@/i18n'
import { withKeys } from '@/lib/shortcutKeys'
import { ROOM_FOR_SIDEBAR } from '@/lib/pageScroll'

// Whether the sidebar was left open beside the results, kept on this device.
const SIDEBAR_KEY = 'qbminimal.searchSidebar'

// One and the same, so the results aren't filtered and drawn again for it.
const NO_FILTERS: ColumnFilters = {}

export function SearchView() {
  const search = useSearchJob()
  const queryClient = useQueryClient()
  const { data: plugins, isError: pluginsFailed } = useSearchPlugins()
  // Asked for ahead, so the sidebar opens with its saved searches rather than filling in after.
  usePrefetchQuery(SAVED_SEARCHES)
  const [pattern, setPatternState] = useState(search.pattern)
  const [category, setCategory] = useState(search.category)
  // Column filters belong to the search shown, so a new search starts without them.
  // Kept while another page shows, as is the open filter sheet (useRemembered).
  const [filtersFor, setFiltersFor] = useRemembered<{ job: number | null; filters: ColumnFilters }>('search.filters', { job: null, filters: {} })
  const filters = filtersFor.job === search.jobId ? filtersFor.filters : NO_FILTERS
  // From the latest filters, so several changes in one click (Clear filters) all count.
  const { jobId } = search
  const setFilter = useCallback((id: string, filter: ColumnFilter | null) => setFiltersFor(current => ({ job: jobId, filters: withFilter(current.job === jobId ? current.filters : {}, id, filter) })), [jobId, setFiltersFor])
  // The sidebar starts closed. Where it fits beside the results it stays open once opened there; on
  // phones it opens over the page each time.
  const sideBySide = useMediaQuery(ROOM_FOR_SIDEBAR)
  const [sidebarPref, setSidebarPref] = useState(() => readStored(SIDEBAR_KEY))
  const [sheetOpen, setSheetOpen] = useRemembered('search.sheetOpen', false)
  // The results' column, which the phone filter sheet lines up with.
  const [resultsColumn, setResultsColumn] = useState<HTMLDivElement | null>(null)
  const sidebarOpen = sideBySide ? sidebarPref === 'open' : sheetOpen
  const setSidebarOpen = (open: boolean) => {
    if (!sideBySide) return setSheetOpen(open)
    setSidebarPref(open ? 'open' : null)
    writeStored(SIDEBAR_KEY, open ? 'open' : null)
  }
  const [pluginsOpen, setPluginsOpen] = useState(false)
  const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null)
  const searchText = useCallback((text: string) => { setPatternState(text); document.getElementById('search-pattern')?.focus() }, [])
  // The results shown that can be added, in their order, which ticking goes by.
  const [addable, setAddable] = useState<SearchResult[]>([])
  const [shownCount, setShownCount] = useState(0)
  // The same list again keeps the old one, so drawing the results again doesn't start another round.
  const onShown = useCallback((results: SearchResult[], count: number) => {
    setShownCount(count)
    setAddable(current => (current.length === results.length && current.every((result, i) => result === results[i]) ? current : results))
  }, [])
  const { adding, busy, ask, close, add } = useAddFound<SearchResult>({
    sourceOf: result => ({ link: result.fileUrl, plugin: result.engineName, downloader: downloaderOf(result) }),
    onAdded: results => selection.remove(results.map(resultKey)),
  })
  const askToAdd = useCallback((result: SearchResult) => ask([result]), [ask])
  const selection = useFoundSelection({ memory: 'search', source: search.jobId ?? null, items: addable, keyOf: resultKey, label: t('Selected results'), onAdd: ask })

  const enabled = (plugins ?? []).filter(plugin => plugin.enabled)
  const setPattern = (text: string) => setPatternState(text)

  // Every enabled plugin searches; the sidebar's plugins narrow the results afterwards.
  const submit = (event: FormEvent) => {
    event.preventDefault()
    // The same button stops a running search, and ignores a click that lands just after it ended.
    if (search.running) void search.cancel()
    else if (pattern.trim() && !search.justEnded()) {
      void search.start(pattern.trim(), 'enabled', category)
      // A touchscreen's keyboard would cover half of the results.
      if (window.matchMedia('(pointer: coarse)').matches) document.getElementById('search-pattern')?.blur()
    }
  }

  // A category is searched in, so picking one runs the search shown again with it.
  const changeCategory = (next: string) => {
    setCategory(next)
    if (!(search.searched || search.isStarting()) || !pattern.trim()) return
    // One still running looks in the category picked before.
    if (search.running) void search.cancel()
    void search.start(pattern.trim(), 'enabled', next)
  }

  // Runs a saved search with its own category, shown in the form and sidebar too.
  const runAgain = (saved: SavedSearch) => {
    setPattern(saved.pattern)
    setCategory(saved.category)
    return search.start(saved.pattern, 'enabled', saved.category)
  }
  // Its text and category show in the form and sidebar, as picking a category searches for that text again.
  // One started in another browser has a text that isn't known here before qBittorrent 5.3.
  const openSaved = (id: number, running: boolean, saved: SavedSearch | undefined) => {
    setPattern(saved?.pattern ?? '')
    setCategory(saved?.category ?? 'all')
    search.open(id, running, saved)
  }
  const targets = useMemo(() => searchFilterTargets(search.results), [search.results])
  const pluginCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const result of search.results) if (result.engineName) counts.set(result.engineName, (counts.get(result.engineName) ?? 0) + 1)
    return counts
  }, [search.results])
  const narrowed = category !== 'all' || activeCount(filters) > 0
  const sidebarLabel = narrowed ? t('Filters (on)') : t('Filters')

  const sidebar = (
    <SearchSidebar
      activeId={search.jobId}
      running={search.running}
      onOpen={openSaved}
      onRun={runAgain}
      onStop={(id) => void (id === search.jobId ? search.cancel() : qbitClient.stopSearch(id).then(() => queryClient.invalidateQueries({ queryKey: ['search', 'status'] }), (e) => reportFailure(t('Couldn\'t stop the search in qBittorrent'), e)))}
      onCleared={search.close}
      plugins={enabled}
      pluginsNote={plugins ? null : pluginsFailed ? t('Couldn\'t load plugins') : t('Loading...')}
      pluginCounts={pluginCounts}
      category={category}
      onCategoryChange={changeCategory}
      onManagePlugins={() => setPluginsOpen(true)}
      targets={targets}
      filters={filters}
      onFilterChange={setFilter}
      shownCount={Math.min(shownCount, search.results.length)}
      foundCount={search.results.length}
      loaded={search.loaded}
    />
  )

  return (
    // In the frame (wide screens) the page fills the window: the search field stays, only the
    // results scroll, and the sidebar beside them on its own. Phones scroll the whole page.
    <div className="flex flex-col gap-4 frame:h-full">
      {/* The results put their filter, columns and view buttons here, as the torrent list does,
          shown before a search too so the view can be picked first. */}
      {/* The results put their columns and view buttons here, as the torrent list does, shown before
          a search too so the view can be picked first. The sidebar button comes last. */}
      <PageHeader
        title={t('Search')}
        middle={selection.bar}
        middleWidth={selection.barWidth}
        actions={(
          <>
            <div ref={setToolbarSlot} className="flex items-center gap-1" />
            <Button variant={sidebarOpen ? 'open' : 'outline'} size="icon" className="relative size-8" aria-label={sidebarLabel} title={withKeys(sidebarLabel, 'F')} data-key="f" aria-expanded={sidebarOpen} aria-controls="search-sidebar" onClick={() => setSidebarOpen(!sidebarOpen)}>
              <PanelRight className="size-4" />
              {narrowed && <span aria-hidden className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full bg-primary ring-2 ring-background" />}
            </Button>
          </>
        )}
      />

      {/* A short field: the plugins and category are in the sidebar. Above it, so the sidebar
          starts where the results do. */}
      <form onSubmit={submit} className="flex max-w-xl shrink-0 items-center gap-2 max-sm:-mx-2">
        <SearchInput id="search-pattern" aria-label={t('Search for')} placeholder={t('Search')} title={withKeys(t('Search'), 'S')} data-key="s" value={pattern} onValueChange={setPattern} required={!search.running} className="min-w-0 flex-1" />
        {/* While searching, the spinner turns into a stop button under the pointer. It stops the
            search even with the field emptied: the field is only required to start one. */}
        <Button type="submit" size="icon" className="group rounded-full" aria-label={search.running ? t('Stop search') : t('Search')} title={search.running ? t('Stop search') : t('Search')}>
          {search.running ? (
            <>
              <Loader2 className="size-4 animate-spin group-hover:hidden group-focus-visible:hidden" />
              <X className="hidden size-4 group-hover:block group-focus-visible:block" />
            </>
          ) : <Search className="size-4" />}
        </Button>
        {/* Takes the results and the text away, stopping a search still running, ready for the
            next search. Always there, so the field keeps its width; greyed out with nothing to clear. */}
        <Button type="button" variant="outline" size="icon" disabled={!search.searched} aria-label={t('Clear results')} title={t('Clear results')} onClick={() => { if (search.running) void search.cancel(); search.close(); setPattern(''); document.getElementById('search-pattern')?.focus() }}>
          <Eraser className="size-4" />
        </Button>
      </form>

      {/* Beside the results where it fits, over them on phones, as on the torrent list. */}
      <FilterLayout sideBySide={sideBySide} open={sidebarOpen} sheetOpen={sheetOpen} onSheetOpenChange={setSheetOpen} column={resultsColumn} sidebar={sidebar}>
        <div ref={setResultsColumn} className="flex min-w-0 flex-1 flex-col gap-4 frame:min-h-0">
          <SearchResults searchId={search.jobId ?? null} results={search.results} onAdd={askToAdd} onSearchText={searchText} toolbarSlot={toolbarSlot} filters={filters} onFilterChange={setFilter} selection={selection.list} onShown={onShown} />
          {search.results.length === 0 && search.searched && !search.running && <p className="py-8 text-center text-sm text-muted-foreground">{search.failed ? t('Couldn\'t load the results') : search.loaded ? t('Nothing found') : t('Loading...')}</p>}
          {/* Before the first search: what it does, or what it still needs. */}
          {!search.searched && plugins && (
            <EmptyNote text={enabled.length ? t('Searches all your plugins at once. The results are shown here.') : plugins.length ? t('Every search plugin is turned off. Turn one on under Manage plugins.') : t('No search plugins are installed. Add one under Manage plugins.')}>
              {!enabled.length && <Button type="button" variant="outline" size="sm" onClick={() => setPluginsOpen(true)}>{t('Manage plugins')}</Button>}
            </EmptyNote>
          )}
          {/* Room for the selection bar above the tab bar, so it never covers the last card. */}
          {selection.floating && <div aria-hidden className="h-10 shrink-0 wide:hidden" />}
        </div>
      </FilterLayout>

      <SearchPluginsDialog open={pluginsOpen} onOpenChange={setPluginsOpen} />

      <AddResultsDialog adding={adding} busy={busy} onClose={close} onAdd={(options, fileList) => void add(options, fileList)} />
    </div>
  )
}
