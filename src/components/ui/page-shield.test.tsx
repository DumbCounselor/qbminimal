// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { MenuShield } from './page-shield'

const down = (element: Element, pointerType: string) => {
  const event = new MouseEvent('pointerdown', { bubbles: true })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  fireEvent(element, event)
}

it('keeps the tap that closes a menu from the page behind, but not the next one', () => {
  vi.useFakeTimers()
  const opened = vi.fn()
  const view = (open: boolean) => <><button type="button" onClick={opened}>Card</button>{open && <MenuShield />}</>
  const { rerender } = render(view(true))
  expect(document.documentElement).toHaveProperty('dataset.pageShield', '')
  down(document.querySelector('[data-shield]')!, 'touch')
  rerender(view(false))
  act(() => { vi.runAllTimers() })
  expect(document.documentElement.dataset.pageShield).toBeUndefined()
  const card = screen.getByRole('button')
  fireEvent.click(card)
  expect(opened).not.toHaveBeenCalled()
  fireEvent.click(card)
  expect(opened).toHaveBeenCalledOnce()
  vi.useRealTimers()
})
