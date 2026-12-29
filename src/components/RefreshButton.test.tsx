// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { RefreshButton } from './RefreshButton'

it('turns once per click, and on while busy', () => {
  const onClick = vi.fn()
  const { rerender } = render(<RefreshButton onClick={onClick}>Refresh</RefreshButton>)
  const button = screen.getByRole('button')
  const icon = button.querySelector('svg')!
  // jsdom knows no animations, so React listens there by the event's old name.
  const iterate = () => { fireEvent(icon, new Event('webkitAnimationIteration', { bubbles: true })) }
  const turns = () => icon.getAttribute('class')!.includes('animate-spin')
  expect(turns()).toBe(false)
  fireEvent.click(button)
  expect(onClick).toHaveBeenCalledOnce()
  expect(turns()).toBe(true)
  rerender(<RefreshButton busy onClick={onClick}>Refresh</RefreshButton>)
  iterate()
  expect(turns()).toBe(true)
  rerender(<RefreshButton onClick={onClick}>Refresh</RefreshButton>)
  iterate()
  expect(turns()).toBe(false)
})
