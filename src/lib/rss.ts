import { compareNumbered } from './collate'
import type { RSSFeed, RSSItem } from '@/types'

export interface RawArticle {
  id: string
  title?: string
  date?: string
  author?: string
  description?: string
  link?: string
  torrentURL?: string
  isRead?: boolean
}

export interface RawFeed {
  uid: string
  url: string
  title?: string
  hasError?: boolean
  isLoading?: boolean
  // Seconds. 0 uses qBittorrent's global refresh interval.
  refreshInterval?: number
  lastBuildDate?: string
  articles?: RawArticle[]
}

// rss/items returns a tree: each key is a feed, or a folder holding more of the same.
export type RawRSSTree = { [name: string]: RawFeed | RawRSSTree }

// Every feed and folder, and each feed's articles by the feed's uid.
export interface RSSData {
  feeds: RSSFeed[]
  folders: string[]
  articles: Record<string, RSSItem[]>
}

export interface FlatFeed {
  feed: RSSFeed
  articles: RSSItem[]
}

const isFeed = (node: RawFeed | RawRSSTree): node is RawFeed =>
  typeof (node as RawFeed).uid === 'string' && typeof (node as RawFeed).url === 'string'

// A feed is named after its URL until someone renames it, so the feed's own title reads better then.
const titleOf = (name: string, node: RawFeed | RawRSSTree): string => (isFeed(node) && name === node.url && node.title ? node.title : name)

// A folder's items as their names read: qBittorrent sends capitals before small letters, and 10 before 2.
const inOrder = (tree: RawRSSTree) => Object.entries(tree).sort(([a, one], [b, other]) => compareNumbered(titleOf(a, one), titleOf(b, other)))

// Sort articles by date, newest first, because qBittorrent lists articles in no specific order.
// Articles without a readable date go last.
const timeOf = ({ date }: { date?: string }) => Date.parse(date ?? '') || 0
const newestFirst = <T extends { date?: string }>(articles: T[]) => articles
  .map(article => ({ article, time: timeOf(article) }))
  .sort((a, b) => b.time - a.time)
  .map(({ article }) => article)

export function flattenRSSTree(tree: RawRSSTree, parent = ''): FlatFeed[] {
  return inOrder(tree).flatMap(([name, node]) => {
    // qBittorrent separates item paths with a backslash.
    const path = parent ? `${parent}\\${name}` : name
    if (!isFeed(node)) return flattenRSSTree(node, path)

    const articles = newestFirst(node.articles ?? [])
    return [{
      feed: {
        uid: node.uid,
        path,
        url: node.url,
        title: titleOf(name, node),
        unreadCount: articles.filter(article => !article.isRead).length,
        hasError: !!node.hasError,
        isLoading: !!node.isLoading,
        refreshInterval: node.refreshInterval,
        lastBuildDate: node.lastBuildDate,
      },
      articles: articles.map(article => ({
        id: article.id,
        feedUID: node.uid,
        // qBittorrent leaves out what the feed's article doesn't have.
        title: article.title ?? '',
        url: article.link || article.torrentURL || '',
        torrentUrl: article.torrentURL,
        author: article.author,
        date: article.date,
        description: article.description,
        isRead: !!article.isRead,
      })),
    }]
  })
}

// Every folder path in the tree, including empty ones, parents first.
export function listRSSFolders(tree: RawRSSTree, parent = ''): string[] {
  return inOrder(tree).flatMap(([name, node]) => {
    if (isFeed(node)) return []
    const path = parent ? `${parent}\\${name}` : name
    return [path, ...listRSSFolders(node, path)]
  })
}

// The folder part of an item path, or '' for the top level.
export function getRSSParent(path: string): string {
  const cut = path.lastIndexOf('\\')
  return cut === -1 ? '' : path.slice(0, cut)
}

export function joinRSSPath(folder: string, name: string): string {
  return folder ? `${folder}\\${name}` : name
}

export function readRSSTree(tree: RawRSSTree): RSSData {
  const flat = flattenRSSTree(tree)
  return {
    feeds: flat.map(({ feed }) => feed),
    folders: listRSSFolders(tree),
    articles: Object.fromEntries(flat.map(({ feed, articles }) => [feed.uid, articles])),
  }
}

// The same data with these articles read, as qBittorrent will have it.
export function withRead(data: RSSData, isMeant: (article: RSSItem, feed: RSSFeed) => boolean): RSSData {
  const articles = { ...data.articles }
  const feeds = data.feeds.map(feed => {
    const own = articles[feed.uid] ?? []
    if (!own.some(article => !article.isRead && isMeant(article, feed))) return feed
    articles[feed.uid] = own.map(article => (!article.isRead && isMeant(article, feed) ? { ...article, isRead: true } : article))
    return { ...feed, unreadCount: articles[feed.uid].filter(article => !article.isRead).length }
  })
  return { ...data, feeds, articles }
}

// The same article can come from several feeds, each with its own ID for it, so it's told by its link too.
const sameArticle = (article: RSSItem) => [article.id, article.torrentUrl || article.url, article.title].join('\n')

const byArticle = new WeakMap<RSSData, Map<string, RSSItem[]>>()
function copiesByArticle(data: RSSData): Map<string, RSSItem[]> {
  let copies = byArticle.get(data)
  if (!copies) {
    copies = new Map()
    for (const { uid } of data.feeds) {
      for (const article of data.articles[uid] ?? []) {
        const key = sameArticle(article)
        const known = copies.get(key)
        if (known) known.push(article)
        else copies.set(key, [article])
      }
    }
    byArticle.set(data, copies)
  }
  return copies
}

// This article in every feed that has it.
export const articleCopies = (data: RSSData | undefined, article: RSSItem): RSSItem[] => (data && copiesByArticle(data).get(sameArticle(article))) ?? [article]

// Whether a feed or folder is somewhere in this folder. '' is the top level, which has them all.
export const isInFolder = (path: string, folder: string) => folder === '' || path.startsWith(`${folder}\\`)

// The articles of every feed in a folder, or of all feeds, newest first, each one once. Read in one feed is read.
export function allArticles(data: RSSData, folder = ''): RSSItem[] {
  const inside = new Set(data.feeds.filter(feed => isInFolder(feed.path, folder)).map(feed => feed.uid))
  return newestFirst([...copiesByArticle(data).values()].flatMap(copies => {
    const article = copies.find(copy => inside.has(copy.feedUID))
    if (!article) return []
    return [!article.isRead && copies.some(copy => copy.isRead) ? { ...article, isRead: true } : article]
  }))
}

// What the feed list and picker name a folder by, where a feed goes by its uid.
const FOLDER = 'folder:'
export const folderSource = (path: string) => FOLDER + path
export const sourceFolder = (source: string | null) => (source?.startsWith(FOLDER) ? source.slice(FOLDER.length) : null)

// Names an article among those of every feed: two feeds may use the same ID for different ones.
export const articleKey = (article: RSSItem) => `${article.feedUID}\n${article.id}`

const summaries = new WeakMap<RSSItem, string>()
// An article's summary as text. Read once it's needed: with many feeds, reading them all takes long.
export function articleSummary(article: RSSItem): string {
  if (!article.description) return ''
  const known = summaries.get(article)
  if (known !== undefined) return known
  const text = plainText(article.description)
  summaries.set(article, text)
  return text
}

// What a rule made from an article has to contain. Brackets and | mean something else to
// qBittorrent there, so they become spaces, which part the words that all have to be there.
export const ruleTextFrom = (title: string) => title.replace(/[[\]|]+/g, ' ').replace(/\s+/g, ' ').trim()

// Only the start of a summary shows, so a very long one isn't read whole.
const SUMMARY_LENGTH = 5000

// A summary's words: feeds send it as HTML. The parsed page is never shown, so nothing in it runs or loads.
export function plainText(html: string): string {
  if (!/[<&]/.test(html)) return html
  // Text from two lines or cells doesn't run together.
  const spaced = html.slice(0, SUMMARY_LENGTH).replace(/<(?=\/?(?:p|br|div|li|tr|td|th|h\d)\b)/gi, ' <')
  const { body } = new DOMParser().parseFromString(spaced, 'text/html')
  body.querySelectorAll('script, style').forEach(element => element.remove())
  return (body.textContent ?? '').replace(/\s+/g, ' ').trim()
}
