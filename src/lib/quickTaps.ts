// A finger's taps on what is ticked, counted as it lifts. The browser's own click for a tap gets lost
// when the next one comes while the page is busy, or before the finger before it has lifted; the touch
// never does. The click sent here instead is the same for the control: nothing in it needs to know.

// How far a finger may slide and still tap.
const SLIDE = 10
// Held longer than this it may be a long press, which the browser and the control handle as before.
const HOLD_MS = 450
// A list that moved this recently is still scrolling, and a finger on it only stops it.
const STILL_MS = 100

// Whatever takes a tap itself; the nearest one decides.
const CONTROLS = 'a, button, input, select, textarea, summary, label, [role="menuitem"], [role="menuitemcheckbox"], [data-taps]'
// Tick boxes and switches, wherever they are, and what is marked with data-taps: rows and cards while
// selecting. Not Safari's own switch, which a finger also slides, with a haptic tap.
const TAPS = '[role="checkbox"], [role="menuitemcheckbox"], [data-taps], :root:not(.native-switch) [role="switch"]'

function tapped(target: EventTarget | null): Element | null {
  if (!(target instanceof Element)) return null
  const control = target.closest(CONTROLS)
  const box = control instanceof HTMLLabelElement ? control.control : control
  if (!box?.matches(TAPS) || box.matches(':disabled, [aria-disabled="true"], [data-disabled]')) return null
  return target
}

export function startQuickTaps() {
  const starts = new Map<number, { x: number; y: number; at: number }>()
  const options = { capture: true, passive: true }
  let scrolled: { node: Node; at: number } | null = null
  addEventListener('scroll', (event) => { scrolled = { node: event.target as Node, at: event.timeStamp } }, options)
  addEventListener('touchstart', (event) => {
    for (const touch of Array.from(event.changedTouches)) {
      const moving = scrolled && event.timeStamp - scrolled.at < STILL_MS && scrolled.node.contains(touch.target as Node)
      if (!moving && tapped(touch.target)) starts.set(touch.identifier, { x: touch.clientX, y: touch.clientY, at: event.timeStamp })
    }
  }, options)
  addEventListener('touchcancel', (event) => { for (const touch of Array.from(event.changedTouches)) starts.delete(touch.identifier) }, options)
  addEventListener('touchend', (event) => {
    let first = true
    for (const touch of Array.from(event.changedTouches)) {
      const start = starts.get(touch.identifier)
      starts.delete(touch.identifier)
      // One that can't be cancelled belongs to a scroll.
      if (!start || !event.cancelable || event.timeStamp - start.at > HOLD_MS || Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > SLIDE) continue
      const target = tapped(touch.target)
      if (!target?.isConnected) continue
      // No click of the browser's after it, which would undo it.
      event.preventDefault()
      const click = () => target.dispatchEvent(new MouseEvent('click', {
        bubbles: true, cancelable: true, composed: true, detail: 1, clientX: touch.clientX, clientY: touch.clientY,
        shiftKey: event.shiftKey, ctrlKey: event.ctrlKey, altKey: event.altKey, metaKey: event.metaKey,
      }))
      // Two fingers lifted at once: the second waits until the first one's change is drawn.
      if (first) click()
      else setTimeout(click)
      first = false
    }
  }, { capture: true, passive: false })
}
