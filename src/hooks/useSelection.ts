import { useLayoutEffect, useMemo, useRef } from 'react'
import { changeRemembered, useRemembered } from './useRemembered'
import { rangeBetween } from '@/lib/selection'

// A set of selected keys, with the last clicked one kept as the anchor for Shift ranges. With a
// memory key it's kept while another page shows.
export function useSelection(order: readonly string[], memoryKey?: string) {
  const [selected, setSelected] = useRemembered<ReadonlySet<string>>(memoryKey, () => new Set())
  const anchor = useRef<string | null>(null)
  // What was selected before the Shift range from the anchor began, which stays whatever the range does.
  const before = useRef<ReadonlySet<string> | null>(null)
  // Marked by hand (Shift, a tick, all of them) rather than just the row gone to: moving on keeps that.
  const marked = useRef(false)
  // Moved on from what's marked: the next Shift range starts here, and over marked rows it unmarks them.
  const moved = useRef(false)
  const unmarks = useRef(false)
  // The newest order, for ranges, so the actions below can stay the same function for good.
  const latestOrder = useRef(order)
  useLayoutEffect(() => { latestOrder.current = order })

  // Made once: lists and cards that are drawn again only when their props change keep them.
  const actions = useMemo(() => {
    const start = (key: string | null, isMarked: boolean) => {
      anchor.current = key
      before.current = null
      marked.current = isMarked
      moved.current = false
      unmarks.current = false
    }
    return {
      toggle(key: string) {
        start(key, true)
        setSelected(current => {
          const next = new Set(current)
          if (!next.delete(key)) next.add(key)
          return next
        })
      },
      only(key: string) {
        start(key, false)
        setSelected(new Set([key]))
      },
      // Goes to a row and leaves the selection as it is.
      moveTo(key: string) {
        start(key, true)
        moved.current = true
      },
      isMarked: () => marked.current,
      // Selects everything between the anchor and this key. The anchor stays, as in file managers, so
      // coming back towards it unselects again what the range had added. With nothing clicked yet, or
      // that one gone since, it starts at `from`: the row the keyboard is on.
      extendTo(key: string, from?: string) {
        if (anchor.current === null || !latestOrder.current.includes(anchor.current)) start(from ?? key, true)
        marked.current = true
        const first = anchor.current ?? key
        const range = rangeBetween(latestOrder.current, first, key)
        const again = from !== undefined && moved.current
        setSelected(current => {
          if (before.current === null) {
            // Against the end of the list, there's nothing to go over yet.
            if (again && first === key && current.has(key)) return current
            before.current = current
            unmarks.current = again && current.has(first) && current.has(key)
          }
          if (!unmarks.current) return new Set([...before.current, ...range])
          const drop = new Set(range)
          return new Set([...before.current].filter(other => !drop.has(other)))
        })
      },
      replace(keys: Iterable<string>) {
        start(anchor.current, true)
        setSelected(new Set(keys))
      },
      remove(keys: readonly string[]) {
        start(anchor.current, marked.current)
        const drop = new Set(keys)
        const without = (current: ReadonlySet<string>): ReadonlySet<string> => new Set([...current].filter(key => !drop.has(key)))
        // Often after an answer, when another page may show.
        if (memoryKey === undefined) setSelected(without)
        else changeRemembered(memoryKey, without)
      },
      clear() {
        start(null, false)
        setSelected(new Set())
      },
    }
  }, [setSelected, memoryKey])

  return useMemo(() => ({ selected, ...actions }), [selected, actions])
}
