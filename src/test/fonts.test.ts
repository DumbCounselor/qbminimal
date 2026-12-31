import interPackage from '../../node_modules/@fontsource-variable/inter/wght.css?raw'
import silkscreenPackage from '../../node_modules/@fontsource/silkscreen/400.css?raw'
import interHere from '../inter.css?raw'
import silkscreenHere from '../index.css?raw'
import { expect, it } from 'vitest'

// Each part of a font with its characters.
const parts = (css: string) => new Map([...css.matchAll(/files\/[a-z]+-(.+?)-(?:wght|400)-normal\.woff2[^;]*;[^}]*?unicode-range:\s*([^;]+);/g)]
  .map(match => [match[1], match[2].split(',').map(range => range.trim())]))
const BLANKS = ['U+0', 'U+D', 'U+20', 'U+A0']

// The app declares its fonts itself (why: inter.css). After a font update its lists must follow the package's.
it.each([
  ['Inter', interHere, interPackage],
  ['Silkscreen', silkscreenHere, silkscreenPackage],
])('%s declares the parts the package has, with the space in Latin only', (_, ours, theirs) => {
  const expected = parts(theirs)
  expected.delete('extra')
  for (const [name, ranges] of expected) if (name !== 'latin') expected.set(name, ranges.filter(range => !BLANKS.includes(range)))
  expect(expected.size).toBeGreaterThan(1)
  expect(Object.fromEntries(parts(ours))).toEqual(Object.fromEntries(expected))
})
