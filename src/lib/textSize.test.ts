// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyTextSize, chosenTextSize, setTextSize, textScale } from './textSize'

describe('text size', () => {
  afterEach(() => setTextSize('default'))

  it('defaults to the browser size', () => {
    expect(chosenTextSize()).toBe('default')
    applyTextSize()
    expect(document.documentElement.style.fontSize).toBe('')
  })

  it('remembers and applies a choice', () => {
    setTextSize('large')
    expect(chosenTextSize()).toBe('large')
    expect(document.documentElement.style.fontSize).toBe('112.5%')
  })

  it('ignores an unknown stored value', () => {
    localStorage.setItem('qbminimal.textSize', 'huge')
    expect(chosenTextSize()).toBe('default')
  })

  it('counts a larger size set in the browser too, for the columns', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({ fontSize: '24px' } as CSSStyleDeclaration)
    applyTextSize()
    expect(textScale()).toBe(1.5)
    vi.restoreAllMocks()
    expect(textScale()).toBe(1.5)
  })
})
