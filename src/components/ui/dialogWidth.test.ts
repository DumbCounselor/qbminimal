import { expect, it } from 'vitest'

const sources = import.meta.glob<string>('../**/*.tsx', { eager: true, query: '?raw', import: 'default' })

// `max-w-lg` takes the place of the margin every dialog keeps at the sides of a phone; `sm:max-w-lg` doesn't.
it('leaves every dialog its margin on phones', () => {
  const tags = Object.entries(sources).flatMap(([path, source]) => [...source.matchAll(/<DialogContent[^\n]*/g)].map(([tag]) => `${path}: ${tag}`))
  expect(tags.length).toBeGreaterThan(15)
  expect(tags.filter(tag => /[\s"]max-w-(?!\[calc)/.test(tag))).toEqual([])
})
