import { useMemo, type MouseEvent } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { useLongPress } from '@/hooks/useLongPress'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { Check, ListPlus, Rss } from 'lucide-react'
import { AddedMark, FoundTorrentLinks } from '@/components/torrents/FoundTorrent'
import { useAddedMatcher } from '@/hooks/useApi'
import { useGrowingList } from '@/hooks/useGrowingList'
import { cn } from '@/lib/utils'
import { ShortTime } from '@/components/ShortTime'
import { webLink } from '@/lib/webLink'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { articleKey, articleSummary } from '@/lib/rss'
import type { RSSFeed, RSSItem } from '@/types'
import { t } from '@/i18n'

interface ArticleListProps {
  articles: RSSItem[]
  // Every feed an article may come from.
  feeds: RSSFeed[]
  // With the articles of every feed, each says which it's from. One feed's name is in the picker already.
  showFeed?: boolean
  onOpened: (article: RSSItem) => void
  onAdd: (article: RSSItem) => void
  onMarkRead: (article: RSSItem) => void
  onMakeRule: (article: RSSItem) => void
  // Changes with the feed and the search, so the list starts again from its top.
  restart?: unknown
  // The ticked articles, by their keys (articleKey). With Shift, `onToggle` ticks everything from the last one.
  selected: ReadonlySet<string>
  onToggle: (key: string, range: boolean) => void
}

// A feed's articles, unread ones in bold, as rows like the Logs page's. Opening one marks it read.
// Those with a torrent can be ticked, as search results can: with a mouse by a click beside the title,
// on touch screens by a held finger first, and then by taps.
export function ArticleList({ articles, feeds, showFeed = false, onOpened, onAdd, onMarkRead, onMakeRule, restart, selected, onToggle }: ArticleListProps) {
  // Some feeds start every title with their own name, like "Distro releases: item 1".
  const byUID = useMemo(() => new Map(feeds.map(feed => [feed.uid, feed])), [feeds])
  const shown = (title: string, feed?: RSSFeed) => {
    const lower = title.toLowerCase()
    for (const name of [feed?.title, feed?.path.split('\\').at(-1)]) {
      if (!name || !lower.startsWith(name.toLowerCase())) continue
      const rest = /^\s*[:\-–—|]\s*(.+)$/.exec(title.slice(name.length))
      if (rest) return rest[1]
    }
    return title
  }
  const mouse = useMediaQuery('(pointer: fine)')
  const { data: addedMatch } = useAddedMatcher()
  const growing = useGrowingList(articles, restart)
  return (
    <>
    <ul className="list-lines">
      {growing.shown.map(article => (
        <ArticleRow key={articleKey(article)} article={article} feedName={showFeed ? byUID.get(article.feedUID)?.title : undefined} shown={title => shown(title, byUID.get(article.feedUID))} onOpened={onOpened} onAdd={onAdd} onMarkRead={onMarkRead} onMakeRule={onMakeRule} isSelected={selected.has(articleKey(article))} added={!!article.torrentUrl && !!addedMatch?.({ fileUrl: article.torrentUrl, fileName: article.title })} mouse={mouse} ticking={mouse || selected.size > 0} onToggle={onToggle} />
      ))}
    </ul>
    {growing.endMarker}
    </>
  )
}

function ArticleRow({ article, feedName, shown, onOpened, onAdd, onMarkRead, onMakeRule, isSelected, added, mouse, ticking, onToggle }: Pick<ArticleListProps, 'onOpened' | 'onAdd' | 'onMarkRead' | 'onMakeRule' | 'onToggle'> & {
  article: RSSItem
  feedName?: string
  shown: (title: string) => string
  isSelected: boolean
  added: boolean
  mouse: boolean
  // A click or tap ticks it, and its box shows: always with a mouse, on touch screens once one is ticked.
  ticking: boolean
}) {
  const link = webLink(article.url) ?? webLink(article.link)
  // An article without a title goes by its link.
  const title = article.title || link || '-'
  const time = article.date ? Date.parse(article.date) / 1000 : NaN
  const summary = articleSummary(article)
  const key = articleKey(article)
  const from = [feedName, article.author?.trim()].filter(Boolean).join(' · ')
  // One without a torrent can't be added, so it doesn't tick either.
  const canTick = !!article.torrentUrl
  const press = useLongPress(canTick ? () => onToggle(key, false) : undefined)
  // A middle click opens it in a new tab without a click event, and counts as opened too.
  const opens = {
    onClick: () => onOpened(article),
    onAuxClick: (e: MouseEvent) => { if (e.button === 1) onOpened(article) },
  }
  const onRowClick = (e: MouseEvent) => {
    // Before anything in it opens: the end of a hold, or on touch screens a tap on the title while ticking.
    const held = press.wasHeld()
    const target = e.target as HTMLElement
    if (held || (!mouse && ticking && canTick && target.closest('[data-title]'))) {
      e.preventDefault()
      e.stopPropagation()
    } else if (target.closest('a, button')) return
    if (!held && ticking && canTick && !window.getSelection()?.toString()) onToggle(key, e.shiftKey)
  }
  return (
    <li
      {...press.handlers}
      onClickCapture={onRowClick}
      data-taps={(ticking && canTick) || undefined}
      // Shift ticks a range, where the browser would select the text in between.
      onMouseDown={(e) => { if (e.shiftKey && canTick) e.preventDefault() }}
      className={cn(// On phones the title has the row's whole width and the buttons sit below it, as on the Search page's cards.
        'grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2 px-2 py-2 pointer-coarse:select-none [-webkit-touch-callout:none]', ticking && canTick && 'cursor-pointer',
        isSelected ? 'list-row-tinted bg-primary/10 hover:bg-primary/15' : 'hover:bg-muted/60')}
    >
      <span className="row-span-2 flex gap-2">
      {/* On touch screens the box takes the icon's place once ticking starts, so nothing moves. */}
      {ticking && (canTick
        ? <Checkbox className="mt-0.5" aria-label={t('Select {name}', { name: title })} checked={isSelected} onClick={(e) => { e.preventDefault(); onToggle(key, e.shiftKey) }} />
        : mouse && <span aria-hidden className="size-4 shrink-0" />)}
      <Rss className={cn('mt-0.5 size-4 shrink-0', article.isRead ? 'text-muted-foreground' : 'text-primary', !mouse && ticking && canTick && 'sr-only')} aria-label={article.isRead ? t('Read') : t('Unread')} />
      </span>
      <p className={cn('text-sm wrap-anywhere max-sm:col-span-2', article.isRead ? 'text-muted-foreground' : 'font-semibold')} title={link ? undefined : title}>
        {added && <AddedMark />}
        {link ? <a data-title data-taps={(!mouse && ticking && canTick) || undefined} href={link} target="_blank" rel="noopener noreferrer" draggable={mouse} className="hover:underline" title={title} {...opens}><bdi>{shown(title)}</bdi></a> : <bdi>{shown(title)}</bdi>}
      </p>
      <div className="col-start-2 row-start-2 min-w-0 wrap-anywhere max-sm:self-center">
        {(time || from) && <p className="text-xs text-muted-foreground">{!!time && <ShortTime seconds={time} />}{!!time && from && ' · '}{from && <bdi>{from}</bdi>}</p>}
        {summary && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{summary}</p>}
      </div>
      <span className="col-start-3 row-start-2 sm:row-span-2 sm:row-start-1">
      <FoundTorrentLinks name={title} link={article.torrentUrl} page={link} onAdd={() => onAdd(article)} onOpened={() => onOpened(article)}>
        <DropdownMenuItem disabled={article.isRead} onClick={() => onMarkRead(article)}><Check />{t('Mark as read')}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => onMakeRule(article)}><ListPlus />{t('Create download rule')}</DropdownMenuItem>
      </FoundTorrentLinks>
      </span>
    </li>
  )
}
