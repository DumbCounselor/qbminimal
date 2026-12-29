import { useLayoutEffect, type ComponentProps, type MouseEvent, type PointerEvent } from 'react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

let open = 0

// Radix turns the pointer off for the whole page behind an open menu or dialog, and the browser then
// works out the style of everything on it again: with many torrents that took longer than the menu
// itself, on opening and on closing. What covers the page here catches the clicks beside it instead,
// and index.css keeps the pointer on meanwhile, so nothing behind changes.
function useKeepPointer() {
  useLayoutEffect(() => {
    open++
    document.documentElement.dataset.pageShield = ''
    // Not before Radix has put the page back itself, or it would be off for a moment.
    return () => { setTimeout(() => { if (!--open) delete document.documentElement.dataset.pageShield }) }
  }, [])
}

// A quick second click lands here, where the browser would mark the nearest text, search fields included.
const keepSelection = (event: MouseEvent) => event.preventDefault()

// A tap closes at its start, but its click comes at its end and would open what lies behind.
function takeTap({ pointerType }: PointerEvent) {
  if (pointerType === 'mouse') return
  const swallow = (event: Event) => {
    // Still here: Radix closes with the click then.
    if (!(event.target as Element).closest('[data-shield]')) {
      event.preventDefault()
      event.stopPropagation()
    }
    done()
  }
  const done = () => {
    clearTimeout(timer)
    window.removeEventListener('click', swallow, true)
    window.removeEventListener('pointerdown', done, true)
  }
  // A drag or a long hold sends no click, and the next tap counts again.
  const timer = setTimeout(() => {
    window.addEventListener('pointerdown', done, true)
  })
  window.addEventListener('click', swallow, true)
}
const catches = { 'data-shield': '', onMouseDown: keepSelection, onPointerDown: takeTap }

// Behind a menu.
export function MenuShield() {
  useKeepPointer()
  return <div aria-hidden {...catches} className="pointer-events-auto fixed inset-0 z-50 select-none" />
}

// Behind a dialog, which stays as it is, not greyed out.
export function DialogShield({ className, ...props }: ComponentProps<typeof DialogPrimitive.Overlay>) {
  useKeepPointer()
  return <DialogPrimitive.Overlay {...catches} className={cn('fixed inset-0 z-50', className)} {...props} />
}
