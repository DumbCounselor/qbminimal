// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { nextOn, useArrowKeys } from './useArrowKeys'

const at = (id: string, left: number, top: number, width = 100, height = 30) => ({ element: Object.assign(document.createElement('button'), { id }), box: new DOMRect(left, top, width, height) })

it('goes to the nearest line, there to what is most in line, and along a line', () => {
  const [name, browse, port, save] = [at('name', 0, 0, 300), at('browse', 310, 0, 30), at('port', 0, 50, 300), at('save', 310, 100, 30)]
  const others = [name, browse, port, save]
  const next = (side: Parameters<typeof nextOn>[0], from: typeof name) => nextOn(side, from.box, others.filter(other => other !== from))?.id
  expect(next('down', name)).toBe('port')
  expect(next('right', name)).toBe('browse')
  expect(next('left', browse)).toBe('name')
  expect(next('down', port)).toBe('save')
  expect(next('up', name)).toBeUndefined()
})

function Form({ onMenu }: { onMenu: () => void }) {
  useArrowKeys()
  return (
    <main data-pane>
      <input aria-label="Name" defaultValue="ab" />
      <input aria-label="Port" type="number" defaultValue="1" />
      <input aria-label="Off" disabled />
      <button aria-haspopup="menu" onKeyDown={onMenu}>More</button>
      <button>Save</button>
    </main>
  )
}

it('goes through fields, past what is greyed out and a menu button, and a number, which stays as it is', () => {
  // jsdom lays nothing out: one below the other, in their order.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return new DOMRect(0, [...document.querySelectorAll('input, button')].indexOf(this) * 40, 100, 30)
  })
  const onMenu = vi.fn()
  render(<Form onMenu={onMenu} />)
  const press = (key: string) => { fireEvent.keyDown(document.activeElement!, { key }); return document.activeElement }
  const [name, port, more, save] = [screen.getByLabelText('Name'), screen.getByLabelText('Port'), screen.getByText('More'), screen.getByText('Save')]
  expect(press('ArrowDown')).toBe(name)
  expect(press('ArrowDown')).toBe(port)
  expect(press('ArrowDown')).toBe(more)
  expect(press('ArrowDown')).toBe(save)
  expect(onMenu).not.toHaveBeenCalled()
  press('ArrowUp')
  expect(press('ArrowUp')).toBe(port)
  // Also after typing there, and without counting.
  press('5')
  expect(press('ArrowDown')).toBe(more)
  expect(port).toHaveValue(1)
  vi.restoreAllMocks()
})

it('leaves a drop-down with the arrows, also after choosing there, and opens its list with Enter', () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return new DOMRect(0, [...document.querySelectorAll('select, input')].indexOf(this) * 40, 100, 30)
  })
  const Filter = () => { useArrowKeys(); return <main><select aria-label="Column"><option>Name</option><option>Size</option></select><input aria-label="Text" /></main> }
  render(<Filter />)
  const column = screen.getByLabelText<HTMLSelectElement>('Column')
  column.showPicker = vi.fn()
  column.focus()
  fireEvent.keyDown(column, { key: 'Enter' })
  expect(column.showPicker).toHaveBeenCalled()
  fireEvent.change(column, { target: { value: 'Size' } })
  // With nothing above, it stays, and what's chosen too.
  expect(fireEvent.keyDown(column, { key: 'ArrowUp' })).toBe(false)
  fireEvent.keyDown(column, { key: 'ArrowDown' })
  expect(document.activeElement).toBe(screen.getByLabelText('Text'))
  vi.restoreAllMocks()
})
