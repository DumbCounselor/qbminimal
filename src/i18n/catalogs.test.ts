import { describe, expect, it } from 'vitest'

const catalogs = import.meta.glob<Record<string, string>>('./locales/*.json', { eager: true, import: 'default' })

// qBittorrent's own translations carry its menus' key letters, as in "参照(B)", and the colons of its
// labels. Taken over here, both show where they mean nothing.
describe.each(Object.entries(catalogs))('%s', (path, catalog) => {
  it('has no key letters or stray colons left over from qBittorrent', () => {
    const letters = Object.entries(catalog).filter(([english, text]) => /[（(][A-Z][)）]$/.test(text) && !english.endsWith(')'))
    const colons = path.includes('/zh-') ? Object.entries(catalog).filter(([english, text]) => /[:：]\s*$/.test(text) && !/:\s*$/.test(english)) : []
    expect([...letters, ...colons]).toEqual([])
  })

  it('tells a stalled torrent from a stopped one, and a broken tracker', () => {
    expect(catalog.Stalled).not.toBe(catalog.Stopped)
    expect(catalog['Not working']).not.toBe(catalog.Stopped)
  })

  // A text that sends someone to a setting under another name than the one it has there is no help.
  it('names the settings a text points to as Settings does', () => {
    const wrong = Object.entries(catalog).flatMap(([english, text]) => {
      const path = /Settings(?: > |, )(\w[\w ]*?)(?: > (\w[\w ]*?))?(?=[.;:)]|$)/.exec(english)
      const names = [...(path ? ['Settings', path[1], path[2]] : []), /turn on (Resolve peer countries)/.exec(english)?.[1]]
      return names.filter(name => name && catalog[name] && !text.toLowerCase().includes(catalog[name].toLowerCase())).map(name => `${name}: ${text}`)
    })
    expect(wrong).toEqual([])
  })

  it('has no doubled spaces, and in French none that lets a sign start a line', () => {
    const loose = path.endsWith('/fr.json') ? / {2}|« | [;:?!»](?:\s|$)/ : / {2}/
    expect(Object.values(catalog).filter(text => loose.test(text))).toEqual([])
  })

  // Between right-to-left words, ".unwanted" shows its dot at the other end without a mark before it.
  it.runIf(/\/(ar|fa|he)\.json$/.test(path))('keeps the sign in front of a Latin word there', () => {
    const turned = /(?<![\w}/%.!*$\u200e\u2068])[.!*$%]+[A-Za-z]/
    expect(Object.values(catalog).filter(text => turned.test(text) && /[\u0590-\u08ff]/.test(text))).toEqual([])
    // Firefox doesn't give a field's hint a direction of its own.
    expect(catalog['magnet:?xt=...']).toMatch(/^\u200e.*\u200e$/)
    expect(catalog['/path/to/name.torrent']).toMatch(/^\u200e/)
  })
})
