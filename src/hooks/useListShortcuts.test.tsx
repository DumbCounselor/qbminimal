// @vitest-environment jsdom
import { fireEvent, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useListShortcuts } from './useListShortcuts'

it('inverts the selection with Ctrl+I, and leaves the browser its Ctrl+Shift+I', () => {
  const invertSelection = vi.fn()
  renderHook(() => useListShortcuts({ invertSelection } as unknown as Parameters<typeof useListShortcuts>[0]))
  fireEvent.keyDown(document.body, { key: 'i', code: 'KeyI', ctrlKey: true })
  expect(invertSelection).toHaveBeenCalledTimes(1)
  expect(fireEvent.keyDown(document.body, { key: 'I', code: 'KeyI', ctrlKey: true, shiftKey: true })).toBe(true)
  expect(invertSelection).toHaveBeenCalledTimes(1)
})

it('goes on through the list from the handle of the details on phones, but not from what is in them', () => {
  const move = vi.fn()
  renderHook(() => useListShortcuts({ move } as unknown as Parameters<typeof useListShortcuts>[0]))
  document.body.innerHTML = '<div role="dialog" data-keeps-swipes data-details-sheet="medium"><button data-sheet-handle></button><p><button>Copy</button></p></div>'
  const [handle, copy] = document.querySelectorAll('button')
  fireEvent.keyDown(copy, { key: 'ArrowDown' })
  expect(move).not.toHaveBeenCalled()
  fireEvent.keyDown(handle, { key: 'ArrowDown' })
  expect(move).toHaveBeenCalledTimes(1)
  document.body.innerHTML = ''
})
