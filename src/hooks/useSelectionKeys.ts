import { useEffect } from 'react'
import { pressedKey } from '@/lib/shortcutKeys'
import { isListShortcut } from './useListShortcuts'

// The torrent list's selection keys, for search results and RSS articles: Ctrl or ⌘ + A ticks all,
// with Shift none, and Esc clears.
export function useSelectionKeys({ canSelect, hasSelection, selectAll, clear }: { canSelect: boolean; hasSelection: boolean; selectAll: () => void; clear: () => void }) {
  useEffect(() => {
    if (!canSelect && !hasSelection) return
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !isListShortcut(event)) return
      if (event.key === 'Escape') {
        if (hasSelection) clear()
      } else if (canSelect && (event.metaKey || event.ctrlKey) && !event.altKey && pressedKey(event) === 'a') {
        event.preventDefault()
        if (event.shiftKey) clear()
        else selectAll()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })
}
