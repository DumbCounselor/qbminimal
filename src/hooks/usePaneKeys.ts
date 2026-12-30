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

// The part beside this one on that side of the screen: the nearest, and of several there the first.
// Not one that holds this one or lies above or below it.
function beside(pane: HTMLElement, panes: { pane: HTMLElement; start: HTMLElement }[], right: boolean) {
  const from = pane.getBoundingClientRect()
  const there = panes.filter(({ pane: other }) => other !== pane && !other.contains(pane) && !pane.contains(other)).flatMap(entry => {
    const box = entry.pane.getBoundingClientRect()
    const gap = right ? box.left - from.right : from.left - box.right
    return gap > -2 && box.top < from.bottom && box.bottom > from.top ? [{ ...entry, gap }] : []
  })
  const nearest = Math.min(...there.map(({ gap }) => gap))
  // A page's own edge is a little nearer than the parts in it.
  return there.find(({ gap }) => gap <= nearest + 40)
}

// Alt (⌥) with the left or right arrow goes to the part on that side, such as from the torrents to the
// filters. On a column's title it moves the column instead, and in a text the cursor.
// Alt (⌥) with the down arrow goes to the next part of the page (`data-pane`: the header, the menu,
// a page's section buttons, the page or its list, the filters, the details) and with the up arrow to the
// one before: on every page, whatever is selected or has the focus.
// Inside the menu and the filters the arrows alone then go through what's in them.
export function usePaneKeys() {
  useEffect(() => {
    // Only for focus the keyboard brought: after a click there, the arrows still go through the torrents.
    let clicked = false
    const onFocus = () => { clicked = 'pointer' in document.documentElement.dataset }
    const onKey = (event: KeyboardEvent) => {
      const sideways = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
      if ((event.key !== 'ArrowUp' && event.key !== 'ArrowDown' && !(sideways && event.altKey)) || event.ctrlKey || event.metaKey || event.shiftKey || document.querySelector(KEY_TAKING_LAYERS)) return
      const from = event.target as HTMLElement
      // Elsewhere than on a Mac, Alt and an arrow open a field's list or calendar.
      if (sideways && from.closest?.('input:not([type="checkbox"], [type="radio"], [type="file"]), textarea, th, [data-column], [role="separator"], [role="slider"]')) return
      if (event.altKey && !isMac && from.closest?.('select, input[type="date"], input[list]')) return
      const step = event.key === 'ArrowUp' ? -1 : 1
      if (!event.altKey) {
        const side = from.closest?.('aside[data-pane]')
        if (!side || clicked || from.closest('input, select, textarea, [role="separator"]')) return
        const controls = [...side.querySelectorAll<HTMLElement>(CONTROLS)].filter(control => control.tabIndex >= 0 && isShown(control))
        event.preventDefault()
        controls[controls.indexOf(from) + step]?.focus()
        return
      }
      event.preventDefault()
      // In the order they're on the page, by where each one starts.
      const panes = [...document.querySelectorAll<HTMLElement>('[data-pane]')].filter(isShown)
        .flatMap(pane => { const start = startOf(pane); return start ? [{ pane, start }] : [] })
        .sort((a, b) => (a.start.compareDocumentPosition(b.start) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      if (!panes.length) return
      const now = panes.findIndex(({ pane }) => pane === document.activeElement?.closest('[data-pane]'))
      // From nowhere it starts at the page itself, not the header or the menu.
      const page = Math.max(panes.findIndex(({ pane }) => pane.closest('main')), 0)
      if (sideways) {
        const current = panes[now < 0 ? page : now]
        beside(current.pane, panes, event.key === 'ArrowRight')?.start.focus()
        return
      }
      panes[now < 0 ? page : (now + step + panes.length) % panes.length].start.focus()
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
