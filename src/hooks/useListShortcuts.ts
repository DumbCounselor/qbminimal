import { useEffect, useEffectEvent } from 'react'
import { pressedKey } from '@/lib/shortcutKeys'

// Dialogs and menus that take the keys while open. Not the torrent details on phones and tablets
// (data-keeps-swipes): they leave the list usable, as the details panel on desktop does.
export const KEY_TAKING_LAYERS = '[role="dialog"]:not([data-keeps-swipes]), [role="menu"]'

// Keys typed into a field, or pressed while a dialog or menu is open, aren't list shortcuts.
export function isListShortcut(event: KeyboardEvent) {
  const target = event.target as HTMLElement
  if (target.closest?.('input, textarea, select, [contenteditable="true"]')) return false
  return !document.querySelector(KEY_TAKING_LAYERS)
}

const LIST_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'])

// What the torrent list's keys do. Each runs with the list as it is when the key is pressed.
export interface ListShortcuts {
  hasSelection: boolean
  selectAll: () => void
  selectNone: () => void
  invertSelection: () => void
  start: () => void
  stop: () => void
  add: () => void
  deleteSelection: () => void
  // Escape: closes the details, or else clears the selection.
  escape: () => void
  search: () => void
  toggleFilters: () => void
  toggleView: () => void
  // A key's code, pressed with Option or Alt: runs the action ACTION_KEYS gives it on the
  // selection, telling whether there was one.
  runAction: (code: string, shift: boolean) => boolean
  // The arrows, Page Up and Down, Home, End, with focus anywhere but on a row: goes on from the current
  // torrent, or starts with the first.
  move: (event: KeyboardEvent) => void
}

// Ctrl or ⌘ + A selects every matching torrent and with Shift none, + I swaps the selected and
// unselected ones. With torrents selected, Option or Alt + S starts, + P stops, + D (or Delete)
// asks to delete them, and + the letters in ACTION_KEYS run the other actions. Escape closes the
// details and then clears the selection; S opens the search, F the filters, N adds torrents and V
// switches between table and cards.
export function useListShortcuts(keys: ListShortcuts) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // An Escape that closed a menu or a popup is used up. It may be gone from the page already.
      if (event.defaultPrevented || !isListShortcut(event)) return
      const mod = event.metaKey || event.ctrlKey
      const plain = !mod && !event.altKey && !event.shiftKey
      // Actions on the selection take Option or Alt, so no key alone runs one by accident. Read
      // by the key's place, as Option with a letter types another character on a Mac.
      const altShift = event.altKey && !mod && keys.hasSelection
      const alt = altShift && !event.shiftKey
      const key = pressedKey(event)
      const take = (run: () => void) => { event.preventDefault(); run() }
      if (mod && key === 'a') take(event.shiftKey ? keys.selectNone : keys.selectAll)
      else if (mod && !event.shiftKey && !event.altKey && key === 'i') take(keys.invertSelection)
      else if (event.key === 'Escape') keys.escape()
      else if (alt && event.code === 'KeyS') take(keys.start)
      else if (alt && event.code === 'KeyP') take(keys.stop)
      else if (alt && event.code === 'KeyD') take(keys.deleteSelection)
      // Delete too, and Backspace, which a Mac's delete key sends: deleting asks first.
      else if (keys.hasSelection && !mod && !event.altKey && (event.key === 'Delete' || event.key === 'Backspace')) take(keys.deleteSelection)
      else if (altShift && keys.runAction(event.code, event.shiftKey)) event.preventDefault()
      else if (plain && key === 's') take(keys.search)
      else if (plain && key === 'f') take(keys.toggleFilters)
      else if (plain && key === 'n') take(keys.add)
      else if (plain && key === 'v') take(keys.toggleView)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // Before the page's own scrolling with these keys (Layout), and after the panes' (usePaneKeys), which
  // takes them in the menu and the filters.
  const move = useEffectEvent(keys.move)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || !LIST_KEYS.has(event.key) || !isListShortcut(event)) return
      // A row has its own, and the details, tabs and handles use the arrows themselves. From the handle of the
      // details on phones they go on through the list, with the details following.
      if ((event.target as HTMLElement).closest?.('[data-hash], section[data-pane], [data-details-sheet] :not([data-sheet-handle]), [role="separator"], [role="tablist"], [role="radiogroup"]')) return
      move(event)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
}
