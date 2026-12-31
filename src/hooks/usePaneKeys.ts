import { useEffect } from 'react'
import { isMac } from '@/lib/shortcutKeys'
import { KEY_TAKING_LAYERS } from './useListShortcuts'

// Where the keyboard goes on in a part of the page: the list's current row, the open tab or page, or
// else the first control. A part inside another is one of its own.
export const CONTROLS = ':is(button, a[href], input, select, textarea, [tabindex="0"]):not(:disabled)'
const STARTS = ['[data-hash][tabindex="0"]', '[role="tab"][data-state="active"]', '[aria-current="page"]', CONTROLS]
// Also not the list under maximized details, which is only invisible: it can't take the focus.
export const isShown = (element: HTMLElement) => !element.closest('[inert]') && (element.checkVisibility?.({ visibilityProperty: true, checkVisibilityCSS: true }) ?? true)

export const startOf = (pane: HTMLElement) => {
  for (const start of STARTS) {
    const found = [...pane.querySelectorAll<HTMLElement>(start)].find(element => element.closest('[data-pane]') === pane && isShown(element))
    if (found) return found
  }
}

type Side = 'up' | 'down' | 'left' | 'right'
const SIDES: Record<string, Side> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
interface Pane { pane: HTMLElement; start: HTMLElement }

const follows = (a: Element, b: Element) => Boolean(b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING)

// Above or below the other on the screen, or by their order where they're level.
function isPast(side: 'up' | 'down', element: Element, other: Element) {
  const box = element.getBoundingClientRect()
  const from = other.getBoundingClientRect()
  const below = box.top >= from.bottom - 1 || (box.bottom > from.top + 1 && follows(element, other))
  return below === (side === 'down')
}

// The part on that side of the screen: the nearest, and of several there the one it came from, then the
// one in line with the focused control, then the first.
function paneOn(side: Side, now: Pane, panes: Pane[], cameFrom: HTMLElement | undefined) {
  const from = now.pane.getBoundingClientRect()
  const sideways = side === 'left' || side === 'right'
  const there = panes.flatMap(entry => {
    const { pane } = entry
    if (pane === now.pane) return []
    const box = pane.getBoundingClientRect()
    const at = { ...entry, box }
    // A page's section buttons are inside the page, which goes on above or below them.
    if (pane.contains(now.pane)) {
      if (sideways) return []
      const own = [...pane.querySelectorAll<HTMLElement>(CONTROLS)].filter(control => control.tabIndex >= 0 && control.closest('[data-pane]') === pane && isShown(control) && isPast(side, control, now.pane))
      // Upwards the nearest line, and there its first control.
      const last = own.at(-1)?.getBoundingClientRect()
      const start = side === 'down' ? own[0] : own.find(control => control.getBoundingClientRect().bottom > last!.top)
      return start ? [{ ...at, start, gap: 0 }] : []
    }
    if (now.pane.contains(pane)) return !sideways && isPast(side, pane, document.activeElement ?? now.start) ? [{ ...at, gap: 0 }] : []
    if (sideways) {
      const gap = side === 'right' ? box.left - from.right : from.left - box.right
      return gap > -2 && box.top < from.bottom && box.bottom > from.top ? [{ ...at, gap }] : []
    }
    // The page can scroll away under the header, which is above everything all the same.
    if (pane.matches('header')) return side === 'up' ? [{ ...at, gap: Infinity }] : []
    if (now.pane.matches('header')) return side === 'down' ? [{ ...at, gap: Math.max(0, box.top - from.bottom) }] : []
    if (box.left >= from.right - 1 || box.right <= from.left + 1) return []
    // The details can lie over the end of the list.
    return (box.top - from.top) * (side === 'down' ? 1 : -1) > 1 ? [{ ...at, gap: Math.max(0, side === 'down' ? box.top - from.bottom : from.top - box.bottom) }] : []
  })
  const nearest = Math.min(...there.map(({ gap }) => gap))
  // A page's own edge is a little nearer than the parts in it.
  const near = there.filter(({ gap }) => gap <= nearest + 40)
  const focused = document.activeElement?.getBoundingClientRect()
  const middle = focused ? focused.left + focused.width / 2 : 0
  return near.find(({ pane }) => pane === cameFrom) ?? (sideways ? undefined : near.find(({ box }) => box.left <= middle && box.right >= middle)) ?? near[0]
}

// Alt (⌥) with an arrow goes to the part of the page (`data-pane`: the header, the menu, a page's section
// buttons, the page or its list, the filters, the details) on that side of the screen: from the torrents
// right to the filters, down to the details. With nothing there it stays. Left and right move the column on
// a column's title instead, and the cursor in a text.
// Inside the menu and the filters the arrows alone then go through what's in them.
export function usePaneKeys() {
  useEffect(() => {
    // Only for focus the keyboard brought: after a click there, the arrows still go through the torrents.
    let clicked = false
    let cameFrom: HTMLElement | undefined
    const onFocus = () => { clicked = 'pointer' in document.documentElement.dataset }
    const onKey = (event: KeyboardEvent) => {
      const side = SIDES[event.key]
      const sideways = side === 'left' || side === 'right'
      if (!side || (sideways && !event.altKey) || event.ctrlKey || event.metaKey || event.shiftKey || document.querySelector(KEY_TAKING_LAYERS)) return
      const from = event.target as HTMLElement
      // Elsewhere than on a Mac, Alt and an arrow open a field's list or calendar.
      if (sideways && from.closest?.('input:not([type="checkbox"], [type="radio"], [type="file"]), textarea, th, [data-column], [role="separator"], [role="slider"]')) return
      if (event.altKey && !isMac && from.closest?.('select, input[type="date"], input[list]')) return
      if (!event.altKey) {
        const aside = from.closest?.('aside[data-pane]')
        if (!aside || clicked || from.closest('input, select, textarea, [role="separator"]')) return
        const controls = [...aside.querySelectorAll<HTMLElement>(CONTROLS)].filter(control => control.tabIndex >= 0 && isShown(control))
        event.preventDefault()
        controls[controls.indexOf(from) + (side === 'up' ? -1 : 1)]?.focus()
        return
      }
      event.preventDefault()
      // In the order they're on the page, by where each one starts.
      const panes = [...document.querySelectorAll<HTMLElement>('[data-pane]')].filter(isShown)
        .flatMap(pane => { const start = startOf(pane); return start ? [{ pane, start }] : [] })
        .sort((a, b) => (follows(b.start, a.start) ? -1 : 1))
      if (!panes.length) return
      const now = panes.find(({ pane }) => pane === document.activeElement?.closest('[data-pane]'))
      // From nowhere it starts at the page itself, not the header or the menu.
      const page = panes.find(({ pane }) => pane.closest('main')) ?? panes[0]
      const next = now || sideways ? paneOn(side, now ?? page, panes, cameFrom) : page
      if (!next) return
      cameFrom = (now ?? page).pane
      next.start.focus()
    }
    // First of all, before what the page does with the arrows.
    window.addEventListener('keydown', onKey, { capture: true })
    window.addEventListener('focusin', onFocus)
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true })
      window.removeEventListener('focusin', onFocus)
    }
  }, [])
}
