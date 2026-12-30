// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { QueuePosition } from './QueuePosition'

it('shows the place in the queue only for a torrent waiting in it', () => {
  const text = (state: string, priority: number) => { const { container, unmount } = render(<QueuePosition torrent={{ state, priority }} />); const shown = container.textContent; unmount(); return shown }
  expect([text('queuedDL', 3), text('queuedUP', 12), text('downloading', 1), text('queuedDL', 0)]).toEqual(['#3', '#12', '', ''])
})
