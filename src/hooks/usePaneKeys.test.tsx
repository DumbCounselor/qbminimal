// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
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

it('goes round the parts of the page with Alt and the down arrow, and back with the up arrow', () => {
  render(<Page />)
  expect([down(), down(), down(), down()]).toEqual(['B', 'Two', 'Menu', 'Page'])
  expect([up(), up()]).toEqual(['Menu', 'Two'])
})

it('skips a part that is there but invisible, like the list under maximized details', () => {
  // jsdom has no checkVisibility; this one answers as browsers do.
  HTMLElement.prototype.checkVisibility = function (this: HTMLElement, options) { return !options?.visibilityProperty || getComputedStyle(this).visibility !== 'hidden' }
  try {
    render(<Page />)
    screen.getByText('Title').parentElement!.style.visibility = 'hidden'
    screen.getByText('Two').focus()
    expect([up(), down()]).toEqual(['Page', 'Two'])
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
  expect([down(), down(), down(), up()]).toEqual(['Two', 'Text', 'Two', 'Text'])
})

it('goes to the part on that side with Alt and the left or right arrow, but not from a column title', () => {
  const place = (element: HTMLElement, left: number, right: number) => { element.getBoundingClientRect = () => ({ left, right, top: 0, bottom: 100, width: right - left, height: 100, x: left, y: 0 }) as DOMRect }
  const Parts = () => {
    usePaneKeys()
    return <main data-pane><div data-pane data-testid="list"><table><thead><tr><th><button>Title</button></th></tr></thead></table><div data-hash="a" tabIndex={0}>A</div></div><aside data-pane data-testid="filters"><button>Filter</button></aside></main>
  }
  render(<Parts />)
  place(screen.getByTestId('list'), 0, 100)
  place(screen.getByTestId('filters'), 110, 150)
  screen.getByText('A').focus()
  expect([press('ArrowRight'), press('ArrowRight'), press('ArrowLeft')]).toEqual(['Filter', 'Filter', 'A'])
  screen.getByText('Title').focus()
  expect(press('ArrowRight')).toBe('Title')
})
