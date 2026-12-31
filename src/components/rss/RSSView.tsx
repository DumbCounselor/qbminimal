import { AskToAddDialog } from '@/components/torrents/AskToAddDialog'
import { useAddFound } from '@/components/torrents/useAddFound'
import { useFoundSelection } from '@/components/torrents/useFoundSelection'
import { foldCase } from '@/lib/collate'
import { formatCount } from '@/lib/format'
import { useCallback, useMemo, useRef, useState } from 'react'
import { SectionNav } from '@/components/SectionNav'
import { Check, CheckCheck, FolderPlus, Mail, Plus } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { NativeSelect } from '@/components/NativeSelect'
import { PageHeader } from '@/components/PageHeader'
import { SearchInput } from '@/components/SearchInput'
import { useRSSFeeds, useRSSItems } from '@/hooks/useApi'
import { qbitClient } from '@/lib/api'
import { useRemembered } from '@/hooks/useRemembered'
import { useSection } from '@/hooks/useSection'
import { FILL_PAGE } from '@/lib/pageScroll'
import { ArticleList } from './ArticleList'
import { FeedTree } from './FeedTree'
import { RSSPromptDialog } from './RSSPromptDialog'
import { SwitchedOffNote } from './SwitchedOffNote'
import { RSS_LIST, RSS_SEARCH, RSS_TOOLS, rssName, useRSSAction, type Prompt } from './rssActions'
import { RSSRules, type RuleDraft } from './RSSRules'
import { withKeys } from '@/lib/shortcutKeys'
import { EmptyNote } from '@/components/EmptyNote'
import { t } from '@/i18n'
import { allArticles, articleCopies, articleKey, articleSummary, folderSource, isInFolder, ruleTextFrom, sourceFolder, withRead, type RSSData } from '@/lib/rss'
import { RefreshButton } from '@/components/RefreshButton'
import { BarButton } from '@/components/torrents/SelectionBar'
import { cn } from '@/lib/utils'
import type { RSSFeed, RSSItem } from '@/types'

type Section = 'articles' | 'feeds' | 'rules'

// One section at a time, picked like the Settings sections, so no list runs on below another.
const SECTIONS: { id: Section; title: string }[] = [
  { id: 'articles', get title() { return t('Articles') } },
  { id: 'feeds', get title() { return t('Feeds') } },
  { id: 'rules', get title() { return t('Download rules') } },
]

// Picked in the feed list for the articles of every feed.
const ALL = 'all'
const NO_FEEDS: RSSFeed[] = []
const NO_FOLDERS: string[] = []
const NOTHING_OPENED: ReadonlySet<string> = new Set()

export function RSSView() {
  const queryClient = useQueryClient()
  const feedsQuery = useRSSFeeds()
  const [section, setSection] = useSection('rss.section', SECTIONS)
  const [chosenFeed, setChosenFeed] = useRemembered<string | null>('rss.feed', null)
  // Kept while another page shows, as the torrent list's search is.
  const [articleSearch, setArticleSearch] = useRemembered('rss.articleSearch', '')
  const [feedSearch, setFeedSearch] = useRemembered('rss.feedSearch', '')
  const [prompt, setPrompt] = useState<Prompt | null>(null)
  // The feed or folder whose articles are about to be marked read, asked about first.
  const [readAll, setReadAll] = useState<string | null>(null)
  const action = useRSSAction()

  const feeds = feedsQuery.data?.feeds ?? NO_FEEDS
  const folders = feedsQuery.data?.folders ?? NO_FOLDERS
  // The chosen folder ('' for every feed), or the chosen feed or the only one there is.
  const picked = sourceFolder(chosenFeed)
  const folder = picked !== null && folders.includes(picked) ? picked : ''
  const feed = folder ? undefined : feeds.find(f => f.uid === chosenFeed) ?? (feeds.length === 1 ? feeds[0] : undefined)
  const source = !feeds.length ? undefined : folder ? folderSource(folder) : feed?.uid ?? ALL
  const articlesQuery = useRSSItems(feed?.uid ?? null, folder)
  const [unreadOnly, setUnreadOnly] = useRemembered('rss.unreadOnly', false)
  // Opened while only unread ones show: they stay until another feed is picked or the filter is
  // turned on again, or the list would move away under the pointer.
  const [opened, setOpened] = useRemembered('rss.opened', NOTHING_OPENED)
  const chooseFeed = (uid: string) => { setChosenFeed(uid); setOpened(NOTHING_OPENED) }

  // Shown read at once. Read state is a convenience, so a failure to save it isn't worth a message:
  // the list, asked for again, has them unread then.
  const saving = useRef(0)
  const saveRead = async (isMeant: Parameters<typeof withRead>[1], send: () => Promise<unknown>[]) => {
    saving.current++
    // A list asked for before would have them unread.
    await queryClient.cancelQueries({ queryKey: ['rss', 'feeds'] })
    queryClient.setQueryData<RSSData>(['rss', 'feeds'], data => data && withRead(data, isMeant))
    await Promise.allSettled(send())
    // With another one still on its way, that one asks.
    if (--saving.current === 0) void queryClient.invalidateQueries({ queryKey: ['rss'] })
  }

  const markAllRead = (path: string) => void saveRead((_article, feed) => feed.path === path || isInFolder(feed.path, path), () => [qbitClient.markAsRead(path)])
  // In every feed that has it.
  const markRead = (articles: RSSItem[]) => {
    const copies = articles.flatMap(article => articleCopies(feedsQuery.data, article)).filter(copy => !copy.isRead)
    const paths = new Map(feeds.map(f => [f.uid, f.path]))
    const meant = new Set(copies.map(articleKey))
    if (copies.length) void saveRead(article => meant.has(articleKey(article)), () => copies.flatMap(copy => { const path = paths.get(copy.feedUID); return path === undefined ? [] : [qbitClient.markAsRead(path, copy.id)] }))
  }
  const openArticle = (article: RSSItem) => {
    if (article.isRead) return
    if (unreadOnly) setOpened(current => new Set([...current, articleKey(article)]))
    markRead([article])
  }

  // A rule for articles like this one, to look over and save in the rules section.
  const [draft, setDraft] = useState<RuleDraft | null>(null)
  const dropDraft = useCallback(() => setDraft(null), [])
  const makeRule = (article: RSSItem) => {
    const from = new Set(articleCopies(feedsQuery.data, article).map(copy => copy.feedUID))
    setDraft({ name: article.title.trim(), mustContain: ruleTextFrom(article.title), affectedFeeds: feeds.filter(f => from.has(f.uid)).map(f => f.url) })
    setSection('rules')
  }

  // qBittorrent fetches feeds after it has answered, and says so on each.
  const refreshing = (some: RSSFeed[]) => action.isPending || some.some(f => f.isLoading)
  const refresh = (path: string, label: string) => action.mutate({ work: () => qbitClient.refreshRSSItem(path), done: label, failed: t('Failed to refresh') })

  const { adding, busy, ask, close, add } = useAddFound<RSSItem>({
    sourceOf: article => ({ link: article.torrentUrl! }),
    onAdded: added => {
      // Downloaded is read, as in qBittorrent itself.
      markRead(added)
      selection.remove(added.map(articleKey))
    },
  })

  const needle = foldCase(articleSearch.trim())
  const { data: listed } = articlesQuery
  const articles = useMemo(() => (listed ?? []).filter(a => (!unreadOnly || !a.isRead || opened.has(articleKey(a)))
    && (!needle || foldCase(a.title || a.url || '').includes(needle) || foldCase(articleSummary(a)).includes(needle))), [listed, needle, unreadOnly, opened])
  // Each article once, as the list has them.
  const unreadIn = useMemo(() => {
    const { data } = feedsQuery
    return new Map(data ? ['', ...data.folders].map(path => [path, allArticles(data, path).filter(a => !a.isRead).length]) : [])
  }, [feedsQuery])
  const withUnread = (name: string, unread = 0) => (unread > 0 ? `${name} (${formatCount(unread)})` : name)
  const feedOptions = feeds.map(f => <option key={f.uid} value={f.uid}>{withUnread(f.title, f.unreadCount)}</option>)
  const shownFeeds = feed ? [feed] : feeds.filter(f => isInFolder(f.path, folder))
  const unreadCount = shownFeeds.reduce((sum, f) => sum + f.unreadCount, 0)
  // Ticked only where the articles show.
  const addable = useMemo(() => (section === 'articles' ? articles.filter(article => article.torrentUrl) : []), [section, articles])
  const selection = useFoundSelection({ memory: 'rss', source, items: addable, keyOf: articleKey, label: t('Selected articles'), onAdd: ask, actions: ticked => (
    <BarButton label={t('Mark as read')} disabled={ticked.every(article => article.isRead)} onClick={() => markRead(ticked)}><Check className="size-4" /></BarButton>
  ) })
  const note = (text: string) => <p className="py-8 text-center text-sm text-muted-foreground">{text}</p>
  const noFeeds = (
    <EmptyNote text={t('No feeds yet.')}>
      <Button variant="outline" size="sm" onClick={() => setPrompt({ kind: 'addFeed' })}><Plus />{t('Add feed')}</Button>
    </EmptyNote>
  )

  return (
    // The page fills the screen and the section's list scrolls on its own.
    <div className={FILL_PAGE}>
      <PageHeader title={t('RSS')} middle={selection.bar} middleWidth={selection.barWidth} />
      <SectionNav label={t('RSS sections')} sections={SECTIONS} current={section} onChange={setSection} className="max-sm:-mx-2" />

      <Card className="min-h-0 flex-1">
        <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
          {section === 'articles' && (
            <>
              <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
                <SearchInput className={RSS_SEARCH} aria-label={t('Filter articles')} placeholder={t('Search')} title={withKeys(t('Search'), 'S')} data-key="s" value={articleSearch} onValueChange={setArticleSearch} />
                {/* On phones below the rest, with room for the feed's name. */}
                <NativeSelect className="order-last w-full sm:order-none sm:ms-auto sm:w-56" aria-label={t('Feed')} value={source ?? ''} disabled={feeds.length === 0} onChange={(e) => chooseFeed(e.target.value)}>
                  {feeds.length > 1 && <option value={ALL}>{withUnread(t('All feeds'), unreadIn.get(''))}</option>}
                  {folders.length > 0 ? (
                    <>
                      <optgroup label={t('Folders')}>
                        {folders.map(path => <option key={path} value={folderSource(path)}>{withUnread(path.replaceAll('\\', ' / '), unreadIn.get(path))}</option>)}
                      </optgroup>
                      <optgroup label={t('Feeds')}>{feedOptions}</optgroup>
                    </>
                  ) : feedOptions}
                </NativeSelect>
                <div className={cn(RSS_TOOLS, 'sm:ms-0')}>
                <RefreshButton busy={refreshing(shownFeeds)} size="icon" className="shrink-0" aria-label={feed || folder ? t('Refresh') : t('Refresh all feeds')} title={feed || folder ? t('Refresh') : t('Refresh all feeds')} disabled={feeds.length === 0} onClick={() => refresh(feed?.path ?? folder, feed ? t('Refreshing feed') : folder ? t('Refreshing folder') : t('Refreshing all feeds'))} />
                <Button variant={unreadOnly ? 'open' : 'outline'} size="icon" className="shrink-0" aria-label={t('Unread only')} title={t('Unread only')} aria-pressed={unreadOnly} disabled={feeds.length === 0} onClick={() => { setUnreadOnly(!unreadOnly); setOpened(NOTHING_OPENED) }}><Mail /></Button>
                <Button variant="outline" size="icon" className="shrink-0" aria-label={t('Mark all as read')} title={t('Mark all as read')} disabled={unreadCount === 0} onClick={() => setReadAll(feed?.path ?? folder)}><CheckCheck /></Button>
                </div>
              </div>
              <SwitchedOffNote of="feeds" />
              <div className={RSS_LIST}>
                {feedsQuery.isLoading ? note(t('Loading feeds...'))
                  : !feedsQuery.data ? note(t('Couldn\'t load RSS'))
                  : !feeds.length ? noFeeds
                  : articlesQuery.isLoading ? note(t('Loading articles...'))
                  : articles.length === 0 ? note(needle ? t('No matching entries') : unreadOnly && listed?.length ? t('No unread articles') : t('No articles'))
                  : <ArticleList articles={articles} feeds={feeds} showFeed={!feed} restart={`${source} ${unreadOnly} ${needle}`} selected={selection.list.selected} onToggle={selection.list.toggle} onOpened={openArticle} onAdd={article => ask([article])} onMarkRead={article => markRead([article])} onMakeRule={makeRule} />}
                {/* Room for the selection bar above the tab bar, so it never covers the last article. */}
                {selection.floating && <div aria-hidden className="h-12 wide:hidden" />}
              </div>
            </>
          )}
          {section === 'feeds' && (
            <>
              <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
                <SearchInput className={RSS_SEARCH} aria-label={t('Filter feeds')} placeholder={t('Search')} title={withKeys(t('Search'), 'S')} data-key="s" value={feedSearch} onValueChange={setFeedSearch} />
                <div className={RSS_TOOLS}>
                <RefreshButton busy={refreshing(feeds)} size="icon" className="shrink-0" aria-label={t('Refresh all feeds')} title={t('Refresh all feeds')} disabled={feeds.length === 0} onClick={() => refresh('', t('Refreshing all feeds'))} />
                <Button variant="outline" size="icon" className="shrink-0" aria-label={t('New folder')} title={t('New folder')} onClick={() => setPrompt({ kind: 'addFolder' })}><FolderPlus /></Button>
                <Button variant="outline" size="icon" className="shrink-0" aria-label={t('Add feed')} title={withKeys(t('Add feed'), 'N')} data-key="n" onClick={() => setPrompt({ kind: 'addFeed' })}><Plus /></Button>
                </div>
              </div>
              <SwitchedOffNote of="feeds" />
              <div className={RSS_LIST}>
                {feedsQuery.isLoading ? note(t('Loading feeds...')) : !feedsQuery.data ? note(t('Couldn\'t load RSS')) : feeds.length === 0 && folders.length === 0 ? noFeeds : (
                  // Picking a feed or folder shows its articles.
                  <FeedTree feeds={feeds} folders={folders} search={feedSearch} selected={source ?? null} onSelect={(uid) => { chooseFeed(uid); setSection('articles') }} onRefresh={refresh} onMarkRead={setReadAll} onPrompt={setPrompt} />
                )}
              </div>
            </>
          )}
          {section === 'rules' && <RSSRules draft={draft} onDraftOpened={dropDraft} />}
        </CardContent>
      </Card>
      {prompt && <RSSPromptDialog prompt={prompt} folders={folders} onClose={() => setPrompt(null)} />}
      <AskToAddDialog open={!!adding} names={(adding ?? []).map(article => article.title || article.torrentUrl!)} busy={busy} onClose={close} link={adding?.length === 1 ? adding[0].torrentUrl : undefined} onAdd={(options, fileList) => void add(options, fileList)} />
      <Dialog open={readAll !== null} onOpenChange={(open) => { if (!open) setReadAll(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('Mark all as read?')}</DialogTitle>
            <DialogDescription>{t('Every article in {name} is marked as read.', { name: readAll ? rssName(readAll) : t('All feeds') })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReadAll(null)}>{t('Cancel')}</Button>
            <Button onClick={() => { if (readAll !== null) markAllRead(readAll); setReadAll(null) }}><CheckCheck />{t('Mark all as read')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
