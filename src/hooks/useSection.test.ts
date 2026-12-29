// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import { forgetPages } from './useRemembered'
import { useSection } from './useSection'

const SECTIONS = [{ id: 'one' }, { id: 'two' }] as const
const shown = () => renderHook(() => useSection('test.section', SECTIONS))
// A reload empties the memory, and keeps what the tab stored.
beforeEach(() => { sessionStorage.clear(); forgetPages() })

it('opens the first section, and the last one open after a reload', () => {
  const { result, unmount } = shown()
  expect(result.current[0]).toBe('one')
  act(() => result.current[1]('two'))
  unmount()
  forgetPages()
  expect(shown().result.current[0]).toBe('two')
})

it('opens the first section for one it does not know', () => {
  sessionStorage.setItem('qbminimal.test.section', 'gone')
  expect(shown().result.current[0]).toBe('one')
})
