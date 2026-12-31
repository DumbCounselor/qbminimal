// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { useSwitches } from './useSwitches'

it('shows each change at once, sends them in turn, and takes a refused one back', async () => {
  const saved: Record<string, boolean> = { a: true, b: true }
  const sent: string[] = []
  const answers: ((ok: boolean) => void)[] = []
  const { result } = renderHook(() => useSwitches())
  const turn = (name: string, on: boolean) => act(async () => result.current.turn(name, on, () => {
    sent.push(`${name} ${on}`)
    return new Promise<void>((resolve, reject) => answers.push(ok => { if (ok) { saved[name] = on; resolve() } else reject(new Error('refused')) }))
  }))
  const shown = () => ['a', 'b'].map(name => result.current.isOn(name, saved[name]))
  await turn('a', false)
  await turn('b', false)
  await turn('a', true)
  expect(shown()).toEqual([true, false])
  expect(sent).toEqual(['a false'])
  await act(async () => answers[0](true))
  // The first answer doesn't undo the later change of the same one.
  expect(shown()).toEqual([true, false])
  await act(async () => answers[1](false))
  expect(shown()).toEqual([true, true])
  await act(async () => answers[2](true))
  expect(sent).toEqual(['a false', 'b false', 'a true'])
  expect(shown()).toEqual([true, true])
})
