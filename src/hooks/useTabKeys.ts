import { useEffect } from 'react'
import { KEY_TAKING_LAYERS } from './useListShortcuts'
import { isShown } from './usePaneKeys'

const TABS = ['section[data-pane] [role="tablist"], [data-keeps-swipes] [role="tablist"]', 'nav[data-sections]']

// Alt (⌥) with a digit opens that tab: of the torrent's details while they're open, or else that section
// of the page, as in Settings. By the key's place, as Option types another character on a Mac.
export function useTabKeys() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1]
      if (!digit || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || document.querySelector(KEY_TAKING_LAYERS)) return
      if ((event.target as HTMLElement).closest?.('input:not([type="checkbox"], [type="radio"]), textarea, select')) return
      for (const tabs of TABS) {
        const list = [...document.querySelectorAll<HTMLElement>(tabs)].find(isShown)
        if (!list) continue
        const tab = list.querySelectorAll<HTMLElement>('[role="tab"], button')[Number(digit) - 1]
        if (!tab) return
        event.preventDefault()
        // Radix opens a tab with the focus.
        tab.focus()
        if (tab.role !== 'tab') tab.click()
        return
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
