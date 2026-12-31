import { useEffect } from 'react'
import { isMac } from '@/lib/shortcutKeys'
import { CONTROLS, isShown, startOf } from './usePaneKeys'

type Side = 'up' | 'down' | 'left' | 'right'
const SIDES: Record<string, Side> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }

// Fields whose arrows do something themselves: move through a date or through suggestions.
const OWN_ARROWS = 'input[type="date"], input[type="range"], input[list], textarea'
const MENU_BUTTON = ':is(button[aria-haspopup="menu"], button[role="combobox"]):not([aria-expanded="true"])'

// Whether a drop-down shows its list, which has the arrows then. Older browsers can't tell, and keep the
// keys for the list themselves.
const isOpen = (element: Element) => { try { return element.matches(':open') } catch { return false } }

const isScroller = (element: Element) => element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(element).overflowY)
function scrollerOf(element: Element): HTMLElement | null {
  let box = element.parentElement
  while (box && !isScroller(box)) box = box.parentElement
  return box
}

// The next control on that side. Up and down go to the nearest line, and there to the control most in
// line with this one; left and right stay on the line.
export function nextOn(side: Side, from: DOMRect, others: { element: HTMLElement; box: DOMRect }[]): HTMLElement | undefined {
  const x = (box: DOMRect) => box.left + box.width / 2
  const y = (box: DOMRect) => box.top + box.height / 2
  if (side === 'left' || side === 'right') {
    const sign = side === 'right' ? 1 : -1
    return others
      .filter(({ box }) => Math.abs(y(box) - y(from)) < Math.max(box.height, from.height) / 2 && (x(box) - x(from)) * sign > 1)
      .sort((a, b) => (x(a.box) - x(b.box)) * sign)[0]?.element
  }
  const sign = side === 'down' ? 1 : -1
  const beyond = others
    .filter(({ box }) => (side === 'down' ? y(box) > from.bottom - 1 : y(box) < from.top + 1))
    .sort((a, b) => (y(a.box) - y(b.box)) * sign)
  if (!beyond.length) return undefined
  const line = beyond[0].box
  const gap = (box: DOMRect) => Math.max(0, box.left - from.right, from.left - box.right)
  const offset = (box: DOMRect) => Math.abs(box.left - from.left) + Math.abs(box.right - from.right)
  return beyond
    .filter(({ box }) => Math.abs(y(box) - y(line)) < Math.max(box.height, line.height) / 2)
    .sort((a, b) => gap(a.box) - gap(b.box) || offset(a.box) - offset(b.box))[0].element
}

// Out of a text only from its end or start, where the arrow has nowhere left to go in it.
function leavesText(field: HTMLInputElement | HTMLTextAreaElement, side: Side) {
  const { selectionStart: start, selectionEnd: end, value } = field
  if (!value) return true
  if (start === null || start !== end) return false
  const forwards = side === 'down' || (side === 'right') !== (side !== 'up' && getComputedStyle(field).direction === 'rtl')
  return start === (forwards ? value.length : 0)
}

function find(side: Side, from: HTMLElement, root: Element) {
  const own = scrollerOf(from)
  const visible = (element: HTMLElement, box: DOMRect) => {
    const scroller = scrollerOf(element)
    if (!scroller || scroller === own) return true
    const frame = scroller.getBoundingClientRect()
    return box.top + box.height / 2 > frame.top && box.top + box.height / 2 < frame.bottom
  }
  const others = [...root.querySelectorAll<HTMLElement>(CONTROLS)]
    // A torrent's row is one stop; its own keys do the rest.
    .filter(element => element !== from && element.tabIndex >= 0 && !element.matches('[role="separator"], [role="tabpanel"], [data-hash] *') && isShown(element))
    .map(element => ({ element, box: element.getBoundingClientRect() }))
    .filter(({ element, box }) => box.width > 1 && box.height > 1 && visible(element, box))
  const box = from.getBoundingClientRect()
  // First in the same list, then in the same part, then anywhere on the page.
  for (const area of [own, from.closest('[data-pane]'), root]) {
    if (!area || !root.contains(area)) continue
    const next = nextOn(side, box, others.filter(({ element }) => area.contains(element)))
    if (next) return next
    // Text without a control: the arrows scroll it from there.
    if (side === 'down' && from.matches('[role="tab"]')) return document.getElementById(from.getAttribute('aria-controls') ?? '') ?? undefined
    // Down from the header goes to the page's list, not to what happens to be below.
    if (area.matches('header') && side === 'down') return pageStart()
  }
}

// Where a page starts for the arrows: at its list where it has one, or else at its first part.
function pageStart() {
  const page = document.querySelector<HTMLElement>('main')
  if (!page) return undefined
  const row = [...page.querySelectorAll<HTMLElement>('[data-hash][tabindex="0"], .list-lines button, .list-lines [tabindex="0"], .list-table tbody button')].find(element => {
    if (element.tabIndex < 0 || !isShown(element)) return false
    const frame = scrollerOf(element)?.getBoundingClientRect()
    return !frame || element.getBoundingClientRect().top >= frame.top - 1
  })
  if (row) return row
  const pane = [...page.querySelectorAll<HTMLElement>('[data-pane]')].find(element => isShown(element) && startOf(element)) ?? page
  // Signing in has no parts.
  return startOf(pane) ?? [...page.querySelectorAll<HTMLElement>(CONTROLS)].find(element => element.tabIndex >= 0 && isShown(element))
}

const LAYERS = '[role="dialog"]:not([data-keeps-swipes]), [role="menu"]'
const currentRow = () => document.querySelector<HTMLElement>('main [data-hash][tabindex="0"]')

// Opens what a right-click there does, for the keyboard.
function openMenuOf(target: HTMLElement) {
  delete document.documentElement.dataset.pointer
  const box = target.getBoundingClientRect()
  const inset = Math.min(24, box.width / 2)
  // At its start, also of a row that is scrolled sideways.
  const x = getComputedStyle(target).direction === 'rtl' ? Math.min(box.right, innerWidth) - inset : Math.max(box.left, 0) + inset
  return !target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: box.top + box.height / 2 }))
}

// The arrows go through everything on a page and in a dialog: fields, buttons, rows. A list or tabs
// with arrow keys of their own take them first. In a text they move the cursor, and leave it at its end or
// start. A field reached this way is left with the next arrow too, so passing a date never changes it;
// after any other key its own arrows work. A drop-down opens with Enter or Space, and its arrows always go on, as
// do up and down in a number.
// Ctrl+Enter opens what a right-click there does, on every system. Shift+F10 does so too: Windows and
// Linux browsers do that themselves.
export function useArrowKeys() {
  useEffect(() => {
    let passing: EventTarget | null = null
    let pressed = false
    const go = (event: KeyboardEvent, side: Side) => {
      const target = event.target as HTMLElement
      const layer = [...document.querySelectorAll('[role="dialog"]:not([data-keeps-swipes])')].at(-1)
      const root = target.closest?.('[role="dialog"]') ?? layer ?? document.body
      let next: HTMLElement | undefined
      if (target === document.body || target === root) {
        if (side === 'left' || side === 'right') return
        next = root === document.body ? pageStart() : [...root.querySelectorAll<HTMLElement>(CONTROLS)].find(element => element.tabIndex >= 0 && isShown(element))
      } else next = find(side, target, root)
      if (!next) return
      event.preventDefault()
      next.focus()
      // As Tab does, so typing replaces what's there.
      if (next instanceof HTMLInputElement) next.select()
      passing = next
    }
    const arrowOf = (event: KeyboardEvent) => (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || document.querySelector('[role="menu"], [role="listbox"]') ? undefined : SIDES[event.key])
    // Before a menu's button opens its menu with the arrows, which would stop the way through. Enter and
    // Space open it.
    const onFirst = (event: KeyboardEvent) => {
      pressed = false
      if (!(event.key in SIDES)) passing = null
      // With nothing focused, as after a click beside the list, it's the list's current row.
      const target = event.target === document.body && !document.querySelector(LAYERS) ? currentRow() ?? document.body : event.target as HTMLElement
      // Here too, as Enter on a row opens its details.
      if (((isMac && event.key === 'F10' && event.shiftKey) || (event.key === 'Enter' && event.ctrlKey && !event.altKey && !event.metaKey)) && !target.closest?.('input, textarea, select, form, [role="menu"]') && target !== document.body) {
        // Where nothing opens, the key does what it does anyway.
        if (!openMenuOf(target)) return
        event.preventDefault()
        event.stopPropagation()
        return
      }
      const side = arrowOf(event)
      if (!side || event.target !== target || !target.matches?.(MENU_BUTTON)) return
      go(event, side)
      event.preventDefault()
      event.stopPropagation()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      const target = event.target as HTMLElement
      const side = arrowOf(event)
      if (target instanceof HTMLSelectElement) {
        if (isOpen(target)) return
        if (event.key === 'Enter' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && 'showPicker' in target) {
          event.preventDefault()
          target.showPicker()
          return
        }
        // Also with nowhere to go, or the arrow would choose the next value.
        if (side) event.preventDefault()
      }
      if ((side === 'up' || side === 'down') && target instanceof HTMLInputElement && target.type === 'number') event.preventDefault()
      if (!side || target.closest?.('[data-hash], [role="separator"], [role="slider"], [contenteditable="true"]')) return
      if (target.matches?.('[role="tabpanel"]')) {
        if (side !== 'up' || (isScroller(target) ? target : scrollerOf(target))?.scrollTop) return
        event.preventDefault()
        document.getElementById(target.getAttribute('aria-labelledby') ?? '')?.focus()
        return
      }
      if (target.matches?.(OWN_ARROWS) && passing !== target) {
        if (!(target instanceof HTMLTextAreaElement) || !leavesText(target, side)) return
      } else if (target.matches?.('input:not([type="checkbox"], [type="radio"], [type="file"]), textarea') && (side === 'left' || side === 'right')) {
        if (!leavesText(target as HTMLInputElement, side)) return
      }
      go(event, side)
    }
    const onPointer = () => { passing = null; pressed = true }
    const onRelease = () => { setTimeout(() => { pressed = false }) }
    // Shift+F10 or the menu key: the browser asks for the menu itself, and not every one tells of the key.
    const onMenu = (event: MouseEvent) => {
      if (!event.isTrusted || pressed) return
      delete document.documentElement.dataset.pointer
      if (event.target !== document.body && event.target !== document.documentElement) return
      const row = document.querySelector(LAYERS) ? null : currentRow()
      if (row && openMenuOf(row)) event.preventDefault()
    }
    window.addEventListener('keydown', onFirst, { capture: true })
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer, { capture: true })
    window.addEventListener('pointerup', onRelease, { capture: true })
    window.addEventListener('pointercancel', onRelease, { capture: true })
    window.addEventListener('contextmenu', onMenu, { capture: true })
    return () => {
      window.removeEventListener('keydown', onFirst, { capture: true })
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer, { capture: true })
      window.removeEventListener('pointerup', onRelease, { capture: true })
      window.removeEventListener('pointercancel', onRelease, { capture: true })
      window.removeEventListener('contextmenu', onMenu, { capture: true })
    }
  }, [])
}
