// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { allArticles, flattenRSSTree, getRSSParent, joinRSSPath, listRSSFolders, plainText, readRSSTree } from './rss'

describe('flattenRSSTree', () => {
  const tree = {
    Movies: { uid: 'a', url: 'https://a.test', title: 'Movie feed', articles: [
      { id: '1', title: 'One', link: 'https://a.test/1', isRead: false },
      { id: '2', title: 'Two', torrentURL: 'magnet:?x', isRead: true },
    ] },
    Folder: { Nested: { uid: 'b', url: 'https://b.test' } },
    'https://c.test/rss': { uid: 'c', url: 'https://c.test/rss', title: 'Feed C' },
  }

  it('flattens folders and keeps each feed path', () => {
    const feeds = flattenRSSTree(tree).map(({ feed }) => [feed.uid, feed.path, feed.title])
    expect(feeds).toEqual([['c', 'https://c.test/rss', 'Feed C'], ['b', 'Folder\\Nested', 'Nested'], ['a', 'Movies', 'Movies']])
  })

  // The page works with every title, so one without stopped it from opening at all.
  it('reads an article the feed gave no title', () => {
    expect(flattenRSSTree({ F: { uid: 'f', url: 'https://f.test', articles: [{ id: '1', torrentURL: 'magnet:?x' }] } })[0].articles[0].title).toBe('')
  })

  it('lists folders, including empty ones', () => {
    expect(listRSSFolders({ ...tree, Empty: {}, Folder: { Nested: tree.Folder.Nested, Inner: {} } })).toEqual(['Empty', 'Folder', 'Folder\\Inner'])
  })

  it('splits and joins item paths', () => {
    expect(getRSSParent('A\\B\\feed')).toBe('A\\B')
    expect(getRSSParent('feed')).toBe('')
    expect(joinRSSPath('', 'feed')).toBe('feed')
    expect(joinRSSPath('A', 'feed')).toBe('A\\feed')
  })
  it('counts unread articles and maps their links', () => {
    const { feed, articles } = flattenRSSTree(tree).find(({ feed: { uid } }) => uid === 'a')!
    expect(feed.unreadCount).toBe(1)
    expect(articles.map(article => article.url)).toEqual(['https://a.test/1', 'magnet:?x'])
  })
  it('handles an empty tree', () => expect(flattenRSSTree({})).toEqual([]))
})

describe('plainText', () => {
  it('leaves the words of an HTML summary, apart', () => {
    expect(plainText('<p>Size: <b>1 GB</b></p><p>Tom &amp; Ann</p><script>bad()</script><img src="x">')).toBe('Size: 1 GB Tom & Ann')
    expect(plainText('No markup')).toBe('No markup')
  })
})

it('lists feeds and folders as they read, not capitals first and 10 before 2', () => {
  const feed = (url: string, title: string) => ({ uid: url, url, title, articles: [] })
  const tree = { Zebra: feed('https://z.test', ''), 'https://a.test': feed('https://a.test', 'news'), 'Feed 10': {}, 'Feed 2': {}, apple: feed('https://b.test', '') }
  expect(flattenRSSTree(tree).map(({ feed: { title } }) => title)).toEqual(['apple', 'news', 'Zebra'])
  expect(listRSSFolders(tree)).toEqual(['Feed 2', 'Feed 10'])
})

it('lists articles newest first, whatever their time zone, and those without a date last', () => {
  const article = (id: string, date?: string) => ({ id, title: id, date })
  const articles = [article('none'), article('old', '01 Dec 2026 10:00:00 +0000'), article('unreadable', 'soon'), article('newest', '02 Dec 2026 09:00:00 -0500'), article('new', '02 Dec 2026 10:00:00 +0000')]
  const [feed] = flattenRSSTree({ Feed: { uid: 'f', url: 'https://f.test', articles } })
  expect(feed.articles.map(({ id }) => id)).toEqual(['newest', 'new', 'old', 'none', 'unreadable'])
})

it('lists a folder\'s articles with those of the folders in it, each once', () => {
  const article = (id: string, isRead = false) => ({ id, title: id, link: `https://a.test/${id}`, isRead })
  const feed = (uid: string, ...articles: ReturnType<typeof article>[]) => ({ uid, url: `https://a.test/${uid}`, articles })
  const data = readRSSTree({ Shows: { a: feed('a', article('1')), Daily: { b: feed('b', article('1'), article('2')) } }, Shows2: { c: feed('c', article('2', true), article('3')) } })
  expect(allArticles(data, 'Shows').map(a => [a.id, a.isRead]).sort()).toEqual([['1', false], ['2', true]])
  expect(allArticles(data, 'Shows\\Daily')).toHaveLength(2)
  expect(allArticles(data)).toHaveLength(3)
})
