import { foldCase } from './collate'

// Letters in an open menu: each item has one from its name, which picks it at once. Opened with the
// keyboard, a menu underlines them. Nothing on the page is changed for that: the browser draws the
// lines over the text (CSS highlights); one that can't do so still takes the letters.

const HIGHLIGHT = 'mnemonic'
// Greyed out ones keep their letter too, so it never picks something else meanwhile.
const ITEMS = '[role^="menuitem"]'

// One key types it: not a letter with a mark, which takes two on some keyboards, nor one of the scripts typed
// by their sound.
const typeable = (letter: string) => /^[\p{Ll}\p{Lo}]$/u.test(letter) && letter.normalize('NFD').length === 1 && !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(letter)

// The place of each name's letter, or -1: the action's own key first, so it's the same with Alt and in
// the menu, then the start of a word, then any other letter still free.
export function pickLetters(names: string[], keys: (string | undefined)[] = []): number[] {
  const taken = new Set<string>()
  const places = names.map(() => -1)
  const take = (i: number, wanted: (letter: string, at: number, name: string) => boolean) => {
    if (places[i] >= 0) return
    const name = names[i]
    for (let at = 0; at < name.length; at++) {
      const letter = foldCase(name[at])
      if (!typeable(letter) || taken.has(letter) || !wanted(letter, at, name)) continue
      taken.add(letter)
      places[i] = at
      return
    }
  }
  names.forEach((_, i) => take(i, letter => letter === keys[i]?.toLowerCase()))
  names.forEach((_, i) => take(i, (_letter, at) => at === 0))
  names.forEach((_, i) => take(i, (_letter, at, name) => /[\s(/-]/.test(name[at - 1] ?? ' ')))
  names.forEach((_, i) => take(i, () => true))
  return places
}

// An item's name is its first text: what follows is a mark or a key.
function nameOfItem(item: Element): Text | null {
  const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) if (walker.currentNode.textContent?.trim()) return walker.currentNode as Text
  return null
}

function lettersOf(menu: Element) {
  // Not a list of columns to tick, where typing a name goes to it.
  if (menu.querySelector('[data-column-key]')) return []
  const items = [...menu.querySelectorAll<HTMLElement>(ITEMS)].filter(item => item.closest('[role="menu"]') === menu)
    .flatMap(item => { const text = nameOfItem(item); return text ? [{ item, text }] : [] })
  const keys = items.map(({ item }) => /^Alt\+(\w)$/.exec(item.getAttribute('aria-keyshortcuts') ?? '')?.[1])
  const places = pickLetters(items.map(({ text }) => text.data), keys)
  // A name without a letter of its own, as in Chinese, still takes the action's key.
  return items.flatMap(({ item, text }, i) => {
    const letter = places[i] < 0 ? keys[i]?.toLowerCase() : foldCase(text.data[places[i]])
    return letter ? [{ item, text, at: places[i], letter, key: keys[i]?.toLowerCase() }] : []
  })
}

// The item a key picks: by the letter typed; from a keyboard of another script, or where Option types a
// sign, by the Latin letter on that key; and by the action's own key.
export function pickedBy<T extends { letter: string; key?: string }>(items: T[], { key, code }: { key: string; code: string }): T | undefined {
  const typed = key.length === 1 ? foldCase(key) : ''
  const latin = /^[a-z]$/.test(typed) ? typed : /^Key([A-Z])$/.exec(code)?.[1].toLowerCase()
  return items.find(({ letter }) => letter === typed) ?? items.find(({ letter }) => letter === latin) ?? items.find(({ key: own }) => own !== undefined && own === latin)
}

const menuOf = (target: EventTarget | null) => (target instanceof Element ? target.closest('[role="menu"]') : null)

export function startMnemonics() {
  const highlights = typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined' ? CSS.highlights : undefined
  const underline = (menu: Element | null) => {
    if (!menu || 'pointer' in document.documentElement.dataset) {
      highlights?.delete(HIGHLIGHT)
      return
    }
    highlights?.set(HIGHLIGHT, new Highlight(...lettersOf(menu).filter(({ at }) => at >= 0).map(({ text, at }) => {
      const range = new Range()
      range.setStart(text, at)
      range.setEnd(text, at + 1)
      return range
    })))
  }
  // An open menu's focus goes along with what's picked in it, into a submenu too.
  if (highlights) addEventListener('focusin', event => underline(menuOf(event.target)))
  // Alt alone shows the letters in a menu opened with the mouse too, and doesn't go to the browser's own menu.
  const onAlt = (event: KeyboardEvent) => {
    const menu = event.key === 'Alt' && !event.ctrlKey && !event.metaKey ? menuOf(event.target) : null
    if (!menu) return
    event.preventDefault()
    delete document.documentElement.dataset.pointer
    underline(menu)
  }
  addEventListener('keydown', onAlt, { capture: true })
  addEventListener('keyup', onAlt, { capture: true })
  // A letter alone or with Alt, as menus of other programs take it.
  addEventListener('keydown', event => {
    const menu = menuOf(event.target)
    const letter = event.altKey ? event.code.startsWith('Key') || event.key.length === 1 : event.key.length === 1
    if (!menu || event.ctrlKey || event.metaKey || !letter || event.key === ' ') return
    const found = pickedBy(lettersOf(menu), event)
    // Alt and a letter opens the browser's own menu, or goes to its address.
    if (!found && event.altKey) event.preventDefault()
    if (!found) return
    // Before Radix, which would only go to the next name with that letter.
    event.preventDefault()
    event.stopPropagation()
    if (found.item.matches('[data-disabled]')) return
    found.item.focus()
    // As Enter there, which also opens a submenu.
    found.item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  }, { capture: true })
}
