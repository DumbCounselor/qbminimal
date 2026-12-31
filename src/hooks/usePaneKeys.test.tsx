// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { usePaneKeys } from './usePaneKeys'

function Page({ dialog }: { dialog?: boolean }) {
  usePaneKeys()
  return (
    <>
      <header data-pane><button>Menu</button></header>
      <aside data-pane><button>Other</button><button aria-current="page">Page</button></aside>
      <main data-pane>
        <div data-pane><button>Title</button><div data-hash="a" tabIndex={-1}>A</div><div data-hash="b" tabIndex={0}>B</div></div>
        <aside data-pane inert><button>Closed</button></aside>
        <section data-pane><button role="tab" data-state="inactive">One</button><button role="tab" data-state="active">Two</button></section>
      </main>
      {dialog && <div role="dialog" />}
    </>
  )
}
const press = (key: string, altKey = true) => { fireEvent.keyDown(document.activeElement!, { key, altKey }); return document.activeElement?.textContent }
const down = () => press('ArrowDown')
const up = () => press('ArrowUp')

// jsdom lays nothing out: these are the places on a wide screen, [left, top, right, bottom].
const place = (element: Element, [left, top, right, bottom]: number[]) => { element.getBoundingClientRect = () => ({ left, right, top, bottom, width: right - left, height: bottom - top, x: left, y: top }) as DOMRect }
const layOut = () => {
  const pane = (text: string) => screen.getByText(text).closest('[data-pane]')!
  const places: [Element, number[]][] = [[pane('Menu'), [0, 0, 100, 10]], [pane('Page'), [0, 10, 20, 100]], [screen.getByRole('main'), [20, 10, 100, 100]], [pane('Title'), [25, 15, 75, 60]], [pane('Two'), [25, 65, 75, 95]]]
  places.forEach(([element, at]) => place(element, at))
}

it('goes to the part on that side of the screen with Alt and an arrow, and stays where there is none', () => {
  render(<Page />)
  layOut()
  expect([down(), down(), down()]).toEqual(['B', 'Two', 'Two'])
  expect([up(), up(), up()]).toEqual(['B', 'Menu', 'Menu'])
  // Back to where it came from.
  expect([down(), press('ArrowLeft'), press('ArrowRight')]).toEqual(['B', 'Page', 'B'])
})

it('skips a part that is there but invisible, like the list under maximized details', () => {
  // jsdom has no checkVisibility; this one answers as browsers do.
  HTMLElement.prototype.checkVisibility = function (this: HTMLElement, options) { return !options?.visibilityProperty || getComputedStyle(this).visibility !== 'hidden' }
  try {
    render(<Page />)
    layOut()
    screen.getByText('Title').parentElement!.style.visibility = 'hidden'
    screen.getByText('Two').focus()
    expect(up()).toBe('Menu')
  } finally {
    delete (HTMLElement.prototype as Partial<HTMLElement>).checkVisibility
  }
})

it('leaves an open dialog alone', () => {
  render(<Page dialog />)
  screen.getByText('Title').focus()
  expect(down()).toBe('Title')
})

it('goes through the menu with the arrows alone, but not after a click there', () => {
  render(<Page />)
  screen.getByText('Page').focus()
  expect([press('ArrowUp', false), press('ArrowUp', false), press('ArrowDown', false)]).toEqual(['Other', 'Other', 'Page'])
  document.documentElement.dataset.pointer = ''
  screen.getByText('Other').focus()
  expect(press('ArrowDown', false)).toBe('Other')
  delete document.documentElement.dataset.pointer
})

it('takes a page\'s section buttons and the rest of it as two parts', () => {
  const Sections = () => { usePaneKeys(); return <main data-pane><nav data-pane><button>One</button><button aria-current="page">Two</button></nav><textarea aria-label="Text" defaultValue="Text" /></main> }
  render(<Sections />)
  place(screen.getByRole('navigation'), [0, 10, 100, 40])
  place(screen.getByLabelText('Text'), [0, 50, 100, 70])
  expect([down(), down(), up()]).toEqual(['Two', 'Text', 'Two'])
  // On phones a search field can lie above the section buttons.
  cleanup()
  render(<Sections />)
  place(screen.getByRole('navigation'), [0, 50, 100, 70])
  place(screen.getByLabelText('Text'), [0, 10, 100, 40])
  screen.getByText('Two').focus()
  expect([down(), up(), down()]).toEqual(['Two', 'Text', 'Two'])
})

it('goes to the part on that side with Alt and the left or right arrow, but not from a column title', () => {
  const Parts = () => {
    usePaneKeys()
    return <main data-pane><div data-pane data-testid="list"><table><thead><tr><th><button>Title</button></th></tr></thead></table><div data-hash="a" tabIndex={0}>A</div></div><aside data-pane data-testid="filters"><button>Filter</button></aside></main>
  }
  render(<Parts />)
  place(screen.getByTestId('list'), [0, 0, 100, 100])
  place(screen.getByTestId('filters'), [110, 0, 150, 100])
  screen.getByText('A').focus()
  expect([press('ArrowRight'), press('ArrowRight'), press('ArrowLeft')]).toEqual(['Filter', 'Filter', 'A'])
  screen.getByText('Title').focus()
  expect(press('ArrowRight')).toBe('Title')
})
