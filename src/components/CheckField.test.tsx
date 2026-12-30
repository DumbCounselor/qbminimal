// @vitest-environment jsdom
import { useState } from 'react'
import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { CheckField } from './CheckField'

function Fields() {
  const [on, setOn] = useState({ One: false, Two: false })
  return <>{(['One', 'Two'] as const).map(name => <CheckField key={name} label={name} checked={on[name]} onChange={(checked) => setOn(current => ({ ...current, [name]: checked }))} />)}</>
}
const at = (identifier: number, clientY = 0) => ({ changedTouches: [{ identifier, clientX: 0, clientY }] })
const states = () => screen.getAllByRole('checkbox').map(box => box.getAttribute('aria-checked'))

it('counts each finger, also one that lands before the last has lifted, and no click after it', () => {
  render(<Fields />)
  const [one, two] = [screen.getByText('One'), screen.getByText('Two')]
  fireEvent.touchStart(one, at(1))
  fireEvent.touchStart(two, at(2))
  fireEvent.touchEnd(one, at(1))
  const end = createEvent.touchEnd(two, at(2))
  fireEvent(two, end)
  expect(states()).toEqual(['true', 'true'])
  expect(end.defaultPrevented).toBe(true)
})

it('leaves a finger that scrolls alone, and still takes a click', () => {
  render(<Fields />)
  fireEvent.touchStart(screen.getByText('One'), at(1))
  fireEvent.touchEnd(screen.getByText('One'), at(1, 30))
  expect(states()).toEqual(['false', 'false'])
  fireEvent.click(screen.getByText('One'))
  expect(states()).toEqual(['true', 'false'])
})
