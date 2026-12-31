import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'

const LONG_PRESS_MS = 500
// A finger that moves this far is scrolling, not holding.
const MOVE_TOLERANCE = 10

// Waits for a finger to stay where it is, for useLongPress and useRowPress.
export function useHold() {
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null)
  const held = useRef(false)
  const cancel = () => {
    if (hold.current) window.clearTimeout(hold.current.timer)
    hold.current = null
  }
  useEffect(() => cancel, [])
  const start = (event: PointerEvent, action: () => void) => {
    const timer = window.setTimeout(() => {
      hold.current = null
      held.current = true
      navigator.vibrate?.(10)
      action()
    }, LONG_PRESS_MS)
    hold.current = { timer, x: event.clientX, y: event.clientY }
  }
  const move = (event: PointerEvent) => {
    const from = hold.current
    if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > MOVE_TOLERANCE) cancel()
  }
  // A new press, which forgets the last one.
  const reset = () => {
    cancel()
    held.current = false
  }
  // Says, once, that the click ending a hold should do nothing more.
  const wasHeld = () => {
    const was = held.current
    held.current = false
    return was
  }
  // `waiting`: a finger is down that hasn't moved, been held or lifted.
  return { reset, start, move, cancel, wasHeld, isHeld: () => held.current, waiting: () => !!hold.current }
}

// A finger held on an element, for touch screens; a mouse uses Ctrl or Cmd and a click instead.
export function useLongPress(onLongPress: (() => void) | undefined) {
  const { reset, start, move, cancel, wasHeld, isHeld } = useHold()
  const handlers = {
    onPointerDown: (e: PointerEvent) => {
      reset()
      if (!onLongPress || e.pointerType === 'mouse') return
      start(e, onLongPress)
    },
    onPointerMove: move,
    onPointerUp: cancel,
    onPointerCancel: cancel,
    // The phone's own menu for a held element would cover the page.
    onContextMenu: (e: MouseEvent) => { if (onLongPress && isHeld()) e.preventDefault() },
  }
  return { handlers, wasHeld }
}
