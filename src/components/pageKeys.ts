import { useEffect, useRef } from 'react'
import { KEY_TAKING_LAYERS } from '@/hooks/useListShortcuts'
import { pressedKey } from '@/lib/shortcutKeys'
import { MENU_PAGES, type PageId } from '@/components/navigation'

// The same letters on every page: S goes to the page's search field, N adds, F shows or hides the
// filters, V switches the view. A page marks what each letter works with `data-key`, and the first
// one in view is used. The torrent list handles its own, with more to do.
function pressPageKey(key: string, event: KeyboardEvent) {
  if (!/^[snfv]$/.test(key)) return
  const target = [...document.querySelectorAll<HTMLElement>(`[data-key="${key}"]`)].find(element => element.getClientRects().length > 0)
  if (!target) return
  event.preventDefault()
  if (target.matches('input, textarea')) target.focus()
  else target.click()
}

// A page's number, 1 to 7 in the menu's order, goes to that page; M opens the menu and ? the list of keys. Not while typing or
// with a window or menu open.
export function usePageKeys(onNavigate: (page: PageId) => void, onMenu: () => void, onHelp: () => void) {
  const navigate = useRef(onNavigate)
  const openMenu = useRef(onMenu)
  const showHelp = useRef(onHelp)
  useEffect(() => { navigate.current = onNavigate; openMenu.current = onMenu; showHelp.current = onHelp })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.metaKey || event.ctrlKey || event.altKey || target.closest?.('input, textarea, select, [contenteditable="true"]') || document.querySelector(KEY_TAKING_LAYERS)) return
      const key = pressedKey(event)
      // French keyboards type a digit only with Shift; without it, the digit's key counts.
      const digit = /^[1-9]$/.test(key) ? key : event.shiftKey ? undefined : /^Digit([1-9])$/.exec(event.code)?.[1]
      const page = digit && MENU_PAGES[Number(digit) - 1]
      if (event.defaultPrevented) return
      if (page) {
        event.preventDefault()
        navigate.current(page.id)
      } else if (event.key === '?') {
        event.preventDefault()
        showHelp.current()
      } else if (event.shiftKey) return
      else if (key === 'm') {
        event.preventDefault()
        openMenu.current()
      } else pressPageKey(key, event)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
