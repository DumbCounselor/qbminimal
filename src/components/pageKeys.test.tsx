// @vitest-environment jsdom
import { fireEvent, render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { usePageKeys } from './pageKeys'
import { MENU_PAGES } from './navigation'

const open = vi.fn()
const menu = vi.fn()
const help = vi.fn()
function Page() {
  usePageKeys(open, menu, help)
  return null
}

it('goes to a page by its number, also where a digit needs Shift, and opens the menu with M', () => {
  render(<Page />)
  const press = (key: string, code: string, shiftKey = false) => fireEvent.keyDown(document.body, { key, code, shiftKey })
  press('2', 'Digit2')
  expect(open).toHaveBeenLastCalledWith(MENU_PAGES[1].id)
  // French: with Shift, and without.
  press('3', 'Digit3', true)
  expect(open).toHaveBeenLastCalledWith(MENU_PAGES[2].id)
  press('"', 'Digit3')
  expect(open).toHaveBeenCalledTimes(3)
  // An exclamation mark, a page there isn't, and Russian.
  press('!', 'Digit1', true)
  press('9', 'Digit9')
  expect(open).toHaveBeenCalledTimes(3)
  press('ь', 'KeyM')
  expect(menu).toHaveBeenCalledOnce()
  press('?', 'Slash', true)
  expect(help).toHaveBeenCalledOnce()
})
