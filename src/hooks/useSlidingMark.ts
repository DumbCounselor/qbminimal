import { useLayoutEffect, useRef } from 'react'

// Slides the mark of the open choice over from the one before, as on Settings' sections and joined choices.
// Each choice has its own mark, so it stays in place when the row wraps or the text or its size changes. On a
// switch the new one starts where the old one is, within a row only: across rows it would run through the names.
// `frames` says how it moves from `start` to `end`. Returns each mark's ref.
export function useSlidingMark<K>(current: K, duration: number, frames: (start: DOMRect, end: DOMRect, mark: HTMLElement) => Keyframe[]) {
  const marks = useRef(new Map<K, HTMLElement>())
  const shown = useRef(current)
  useLayoutEffect(() => {
    const from = marks.current.get(shown.current)
    const to = marks.current.get(current)
    shown.current = current
    if (!from || !to || from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Where the old one is right now, also halfway through its own slide.
    const start = from.getBoundingClientRect()
    for (const mark of [from, to]) mark.getAnimations?.().forEach(animation => animation.cancel())
    const end = to.getBoundingClientRect()
    if (Math.abs(start.top - end.top) > 1) return
    to.animate?.(frames(start, end, to), { duration, easing: 'ease-out' })
    // Only a switch slides, whatever else is drawn again.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [current])
  return (key: K) => (mark: HTMLElement | null) => {
    if (mark) marks.current.set(key, mark)
    else marks.current.delete(key)
  }
}
