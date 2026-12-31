import { afterEach, describe, expect, it, vi } from 'vitest'

const { demoClient } = await import('./demoClient')
const all = { normal: true, info: true, warning: true, critical: true }

describe('demo log', () => {
  afterEach(() => { vi.useRealTimers() })

  // As qBittorrent: each entry is written in the language set at that moment, so a change shows in
  // the entries that follow and the earlier ones stay as they were.
  it('writes the entries after a change of language in that language', async () => {
    expect((await demoClient.getPreferences() as Record<string, unknown>).locale).toBe('en')
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 })
    await demoClient.setPreferences({ locale: 'de' })
    const changed = Date.now() / 1000
    vi.setSystemTime(Date.now() + 120_000)

    const logs = await demoClient.getLogs(all)
    const before = logs.filter(entry => entry.timestamp < changed)
    const after = logs.filter(entry => entry.timestamp > changed)
    expect(before.length).toBeGreaterThan(0)
    expect(after.length).toBeGreaterThan(3)
    // German puts its own quotes around names, and ON reads EIN.
    expect(before.some(entry => /„|: EIN/.test(entry.message))).toBe(false)
    expect(after.every(entry => !/: ON$|"/.test(entry.message))).toBe(true)
    expect(logs.some(entry => entry.message === 'Load qBittorrent translation successful. Locale: de.' || entry.message.includes('Locale: de'))).toBe(true)
  })
})

// Details and the selection go by the hash, so with a new one they would close on a rename.
it('keeps a torrent\'s hash when it is renamed, as qBittorrent does', async () => {
  const [first] = await demoClient.getTorrentsInfo()
  await demoClient.renameTorrent(first.hash, 'renamed')
  await demoClient.renameTorrent(first.hash, 'renamed again')
  expect((await demoClient.getTorrentsInfo()).find(torrent => torrent.hash === first.hash)?.name).toBe('renamed again')
  await demoClient.renameTorrent(first.hash, first.name)
})

// The demo says "Added", "Tag created" and so on, so the change has to show.
describe('what the demo keeps', () => {
  const names = async () => (await demoClient.getTorrentsInfo()).map(torrent => torrent.name)

  it('adds a search result, an article and a magnet link by their names', async () => {
    const { results } = await demoClient.getSearchResults(1)
    const hit = results[0]
    await demoClient.deleteTorrents((await demoClient.getTorrentsInfo()).filter(torrent => torrent.name === hit.fileName).map(torrent => torrent.hash))
    expect(await names()).not.toContain(hit.fileName)
    await demoClient.downloadSearchTorrent(hit.fileUrl)
    expect(await names()).toContain(hit.fileName)
    const article = Object.values((await demoClient.getRSS()).articles).flat()[0]
    await demoClient.addTorrents({ urls: article.torrentUrl! }, [])
    await demoClient.addTorrents({ urls: `magnet:?xt=urn:btih:${'a'.repeat(40)}&dn=Some+name` }, [])
    expect(await names()).toEqual(expect.arrayContaining([article.title, 'Some name']))
  })

  it('keeps trackers added, changed and removed, for that torrent only', async () => {
    const [one, other] = await demoClient.getTorrentsInfo()
    const urls = async (hash: string) => (await demoClient.getTorrentTrackers(hash)).map(tracker => tracker.url).filter(url => !url.startsWith('**'))
    const before = await urls(one.hash)
    const others = await urls(other.hash)
    const [a, b, c] = ['a', 'b', 'c'].map(name => `udp://${name}.example.org:1/announce`)
    // An empty line, one twice, and one it has already.
    await demoClient.addTrackers(one.hash, `${a}\n\n${b}\n${b}\n${before[0]}`)
    expect(await urls(one.hash)).toEqual([...before, a, b])
    await demoClient.editTracker(one.hash, a, c)
    expect(await urls(one.hash)).toEqual([...before, c, b])
    await demoClient.removeTrackers(one.hash, [c, b])
    expect(await urls(one.hash)).toEqual(before)
    expect(await urls(other.hash)).toEqual(others)
  })

  it('lists a new tag until it is deleted', async () => {
    await demoClient.createTags(['brand new'])
    expect(await demoClient.getTags()).toContain('brand new')
    await demoClient.deleteTags(['brand new'])
    expect(await demoClient.getTags()).not.toContain('brand new')
  })

  it('marks one article, then a whole feed, as read', async () => {
    const { feeds: [feed], articles } = await demoClient.getRSS()
    const unread = articles[feed.uid].filter(article => !article.isRead)
    await demoClient.markAsRead(feed.path, unread[0].id)
    expect((await demoClient.getRSS()).feeds[0].unreadCount).toBe(unread.length - 1)
    await demoClient.markAsRead(feed.path)
    expect((await demoClient.getRSS()).feeds[0].unreadCount).toBe(0)
  })
})

// Every torrent once had the same two peers, which looked as if the details mixed torrents up.
describe('demo details', () => {
  it('gives each torrent its own peers and trackers, as many as its row says', async () => {
    const torrents = await demoClient.getTorrentsInfo()
    const seen = new Set<string>()
    for (const torrent of torrents) {
      const { peers } = await demoClient.getTorrentPeers(torrent.hash)
      expect(Object.keys(peers)).toHaveLength(torrent.num_seeds + torrent.num_leechs)
      expect(Object.values(peers).every(peer => peer.files === torrent.name)).toBe(true)
      const key = JSON.stringify(peers)
      if (key !== '{}') expect(seen.has(key)).toBe(false)
      seen.add(key)
      const tracker = (await demoClient.getTorrentTrackers(torrent.hash))[1]
      expect([tracker.url, tracker.num_seeds]).toEqual([torrent.tracker, torrent.num_complete])
    }
    expect(seen.size).toBeGreaterThan(5)
  })
})

describe('demo feeds', () => {
  it('keeps folders and what is moved into them', async () => {
    const paths = async () => { const { feeds, folders } = await demoClient.getRSS(); return [...folders, ...feeds.map(feed => feed.path)] }
    await demoClient.addRSSFolder('Linux')
    await demoClient.moveRSSItem('Distro releases', 'Linux\\Distro releases')
    expect(await paths()).toEqual(expect.arrayContaining(['Linux', 'Linux\\Distro releases']))
    // A folder takes its feeds along, and a taken name is refused.
    await demoClient.moveRSSItem('Linux', 'Movies\\Unix')
    expect(await paths()).toEqual(expect.arrayContaining(['Movies\\Unix', 'Movies\\Unix\\Distro releases']))
    await expect(demoClient.addRSSFolder('Movies')).rejects.toThrow('already exists')
    await demoClient.addRSSFeed('https://a.test/feed', 'Movies')
    expect((await demoClient.getRSS()).feeds.find(feed => feed.url === 'https://a.test/feed')).toMatchObject({ title: 'a.test', unreadCount: 2 })
    await demoClient.removeRSSFeed('Movies')
    expect((await paths()).filter(path => path.startsWith('Movies'))).toEqual([])
  })
})
