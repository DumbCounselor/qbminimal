// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { DropOverlay } from './DropOverlay'

const dataTransfer = { types: ['Files'], files: [] }
const shown = () => screen.queryByText('Drop .torrent files to add them')

it('goes when the pointer leaves the page, also when a row under it was removed meanwhile', () => {
  render(<DropOverlay />)
  const [one, two] = ['one', 'two'].map(() => document.body.appendChild(document.createElement('p')))
  fireEvent.dragEnter(one, { dataTransfer })
  fireEvent.dragEnter(two, { dataTransfer })
  fireEvent.dragLeave(one, { dataTransfer })
  expect(shown()).toBeInTheDocument()
  // Refreshed away: the browser says nothing of leaving it.
  two.remove()
  fireEvent.dragEnter(one, { dataTransfer })
  fireEvent.dragLeave(one, { dataTransfer })
  expect(shown()).toBeNull()
  one.remove()
})
