import { expect, it } from 'vitest'

const sources = import.meta.glob<string>('./**/*.tsx', { query: '?raw', import: 'default', eager: true })

// A browser translating the page swaps the texts for its own, and React's changes to the old ones no
// longer show: speeds stood still in Chrome.
it.each(['GlobalSpeeds', 'SlidingCount', 'ShortTime', 'WindowedRows', 'torrents/TorrentTable', 'torrents/TorrentCards', 'torrents/PeersTab', 'torrents/TrackersTab',
  'torrents/TorrentInfoTab', 'torrents/TorrentStats', 'torrents/SpeedChart'])('keeps what changes by itself in %s out of a browser\'s translation', (file) => {
  expect(sources[`./${file}.tsx`]).toMatch(/<[a-z]+ [^>]*translate="no"|^\s+translate="no"$/m)
})
