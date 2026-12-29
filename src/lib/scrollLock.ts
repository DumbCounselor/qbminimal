import { useEffect } from 'react'

// Stands in for react-remove-scroll-bar (vite.config.ts), which Radix uses to stop the page scrolling
// behind a menu or dialog. That one adds a style sheet each time and takes it away again, and Safari then
// works out the style of the whole page: 0.14 s on every close with 200 cards. Its rules are in index.css
// instead, always there. They leave out the scrollbar's width: the app draws its own, over the page.
const LOCKED = 'data-scroll-locked'

const change = (by: number) => {
  const count = (Number(document.body.getAttribute(LOCKED)) || 0) + by
  if (count > 0) document.body.setAttribute(LOCKED, String(count))
  else document.body.removeAttribute(LOCKED)
}

export function RemoveScrollBar() {
  useEffect(() => {
    change(1)
    return () => change(-1)
  }, [])
  return null
}
