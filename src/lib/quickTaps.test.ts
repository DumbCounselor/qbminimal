// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { startQuickTaps } from './quickTaps'

beforeAll(startQuickTaps)
// Another page's scrolling is no longer this one's.
afterEach(() => { document.body.innerHTML = ''; document.head.dispatchEvent(new Event('scroll', { bubbles: true })) })

function touch(type: string, target: Element, { id = 1, y = 0, cancelable = true, at }: { id?: number; y?: number; cancelable?: boolean; at?: number } = {}) {
  const event = new Event(type, { bubbles: true, cancelable })
  Object.assign(event, { changedTouches: [{ identifier: id, target, clientX: 0, clientY: y }] })
  if (at !== undefined) Object.defineProperty(event, 'timeStamp', { value: at })
  target.dispatchEvent(event)
  return event
}
function page(html: string) {
  document.body.innerHTML = html
  const clicks = vi.fn()
  document.querySelectorAll('[id]').forEach(el => el.addEventListener('click', () => clicks(el.id)))
  return { clicks, el: (id: string) => document.getElementById(id) as HTMLElement }
}

it('counts each finger, also one that lands before the last has lifted, and no click after it', () => {
  const { clicks, el } = page('<button id="a" role="checkbox"></button><label><button id="b" role="checkbox"></button><span class="text">B</span></label>')
  const text = document.querySelector('.text') as Element
  touch('touchstart', el('a'))
  touch('touchstart', text, { id: 2 })
  expect(touch('touchend', el('a')).defaultPrevented).toBe(true)
  touch('touchend', text, { id: 2 })
  expect(clicks.mock.calls).toEqual([['a'], ['b']])
})

it('leaves scrolling, a long press, a stopped scroll and disabled ones alone', () => {
  const { clicks, el } = page('<button id="a" role="checkbox"></button><button id="off" role="checkbox" disabled></button>')
  touch('touchstart', el('a')); touch('touchend', el('a'), { y: 30 })
  touch('touchstart', el('a'), { at: 0 }); touch('touchend', el('a'), { at: 600 })
  document.dispatchEvent(new Event('scroll')); touch('touchstart', el('a')); touch('touchend', el('a'))
  touch('touchstart', el('a'), { at: 9e6 }); touch('touchend', el('a'), { at: 9e6, cancelable: false })
  touch('touchstart', el('a')); touch('touchcancel', el('a')); touch('touchend', el('a'))
  touch('touchstart', el('off')); touch('touchend', el('off'))
  expect(clicks).not.toHaveBeenCalled()
})

it('takes rows marked for it, but not a button or link inside them', () => {
  const { clicks, el } = page('<div id="row" data-taps><span class="text">Row</span><button id="more"></button></div><div id="other"></div>')
  for (const target of [document.querySelector('.text') as Element, el('more'), el('other')]) { touch('touchstart', target); touch('touchend', target) }
  expect(clicks.mock.calls).toEqual([['row']])
})
