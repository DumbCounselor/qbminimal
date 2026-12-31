// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { titleWidths } from './DetailsSort'

// Without a canvas a letter counts 7.2px, so 30 letters need far more than 4rem and "Tier" fits.
describe('titleWidths', () => {
  const labels = { url: 'Address', tier: 'Tier', long: 'A'.repeat(30), longer: 'B'.repeat(40) }
  const widths = { tier: 6, long: 4, longer: 4 }
  const share = (width?: string) => Number(/\* ([\d.]+),/.exec(width ?? '')?.[1])

  it('gives the spare room only to titles that are too long, by how much they lack', () => {
    const [url, tier, long, longer] = titleWidths(['url', 'tier', 'long', 'longer'], labels, widths, 10)
    expect(url).toEqual({ field: 'url' })
    expect(tier.width).toBe('6rem')
    // All of it goes to the two that lack it, counted from what every column takes at least.
    expect(share(long.width) + share(longer.width)).toBeCloseTo(1, 2)
    expect(share(longer.width)).toBeGreaterThan(share(long.width))
    expect(long.width).toContain('(100cqw - 24rem)')
  })

  // Where the table scrolls sideways anyway, a cut title saves nothing.
  it('leaves titles whole where the columns have no room next to each other', () => {
    const { width } = titleWidths(['url', 'tier', 'long'], labels, widths, 10)[2]
    const full = /, ([\d.]+rem)\), min/.exec(width!)?.[1]
    expect(width).toMatch(/^max\(clamp\(/)
    expect(width).toContain(`min((20rem - 100cqw) * 999, ${full})`)
  })

  it('gives one long title everything there is', () => {
    expect(share(titleWidths(['url', 'tier', 'long'], labels, widths, 10)[2].width)).toBe(1)
  })
})
