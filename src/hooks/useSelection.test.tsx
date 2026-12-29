// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { useSelection } from './useSelection'

it('lets go of keys after its page was left, and on one opened anew', () => {
  const show = () => renderHook(() => useSelection(['a', 'b', 'c'], 'test.selected'))
  const first = show()
  act(() => first.result.current.replace(['a', 'b', 'c']))
  first.unmount()
  act(() => first.result.current.remove(['a']))
  const second = show()
  expect([...second.result.current.selected]).toEqual(['b', 'c'])
  act(() => first.result.current.remove(['b']))
  expect([...second.result.current.selected]).toEqual(['c'])
})

it('starts a range anew when the one clicked last is gone', () => {
  const { result, rerender } = renderHook(({ order }) => useSelection(order), { initialProps: { order: ['a', 'b', 'c', 'd'] } })
  act(() => result.current.only('a'))
  act(() => result.current.remove(['a']))
  rerender({ order: ['b', 'c', 'd'] })
  act(() => result.current.extendTo('b'))
  act(() => result.current.extendTo('d'))
  expect([...result.current.selected]).toEqual(['b', 'c', 'd'])
})

it('unselects again what a range had added when it comes back, but nothing selected before', () => {
  const { result } = renderHook(() => useSelection(['a', 'b', 'c', 'd', 'e']))
  act(() => result.current.only('e'))
  act(() => result.current.toggle('b'))
  const extend = (key: string) => { act(() => result.current.extendTo(key)); return [...result.current.selected].sort().join('') }
  expect(['c', 'd', 'c', 'b', 'a', 'b'].map(extend)).toEqual(['bce', 'bcde', 'bce', 'be', 'abe', 'be'])
})

it('keeps what is marked while moving on, adds from there with Shift, and unmarks marked rows gone over again', () => {
  const { result } = renderHook(() => useSelection(['a', 'b', 'c', 'd', 'e', 'f']))
  const extend = (key: string, from: string) => { act(() => result.current.extendTo(key, from)); return [...result.current.selected].sort().join('') }
  act(() => result.current.only('a'))
  expect(result.current.isMarked()).toBe(false)
  expect(extend('b', 'a')).toBe('ab')
  expect(result.current.isMarked()).toBe(true)
  act(() => result.current.moveTo('d'))
  expect(extend('e', 'd')).toBe('abde')
  expect(extend('f', 'e')).toBe('abdef')
  expect(extend('e', 'f')).toBe('abde')
  act(() => result.current.moveTo('b'))
  expect(extend('a', 'b')).toBe('de')
  // At the end of the list nothing changes, and going back over marked rows unmarks them.
  act(() => result.current.moveTo('e'))
  expect(extend('e', 'e')).toBe('de')
  expect(extend('d', 'e')).toBe('')
})
