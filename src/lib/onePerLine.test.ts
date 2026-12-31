import { expect, it } from 'vitest'
import { getChangedPreferences } from './preferences'
import { encodeUrlList } from './torrentCreator'
import { onePerLine } from './onePerLine'

it('puts addresses pasted on one line on lines of their own', () => {
  expect(onePerLine('udp://a.test/1 http://b.test/2\twss://c.test\n\n  https://d.test')).toBe('udp://a.test/1\nhttp://b.test/2\nwss://c.test\n\n  https://d.test')
  expect(onePerLine('magnet:?dn=My magnet film&tr=http://t.test')).toBe('magnet:?dn=My magnet film&tr=http://t.test')
})

it('gives the torrent creator each of them too', () => {
  expect(encodeUrlList('http://a.test/1 udp://b.test/2')).toBe('http%3A%2F%2Fa.test%2F1|udp%3A%2F%2Fb.test%2F2')
})

it('takes apart the trackers in Settings, and leaves HTTP headers alone', () => {
  const headers = 'Location: https://a.test'
  expect(getChangedPreferences({ add_trackers: '', web_ui_custom_http_headers: '' }, { add_trackers: 'http://a.test/1 udp://b.test/2', web_ui_custom_http_headers: headers }).changes)
    .toEqual({ add_trackers: 'http://a.test/1\nudp://b.test/2', web_ui_custom_http_headers: headers })
})
