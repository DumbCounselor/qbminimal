// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render as renderPlain, screen } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import { ArticleList } from './ArticleList'

// Whether one is already among the torrents comes from the torrent list.
vi.mock('@/hooks/useApi', () => ({ useAddedMatcher: () => ({ data: (found: { fileUrl: string }) => found.fileUrl === 'magnet:?added' }) }))
const rest = { feeds: [], onMarkRead: () => {}, onMakeRule: () => {} }
const client = new QueryClient()
const render = (page: ReactElement) => renderPlain(page, { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> })

it('counts an article opened with the middle button as opened', () => {
  const onOpened = vi.fn()
  render(<ArticleList articles={[{ id: '1', feedUID: 'f', title: 'News', link: 'https://a.test/1', isRead: false }]} onOpened={onOpened} onAdd={() => {}} selected={new Set()} onToggle={() => {}} {...rest} />)
  for (const link of screen.getAllByRole('link')) {
    fireEvent(link, new MouseEvent('auxclick', { bubbles: true, button: 1 }))
    fireEvent(link, new MouseEvent('auxclick', { bubbles: true, button: 2 }))
  }
  expect(onOpened).toHaveBeenCalledTimes(2)
})

const article = (id: string, torrentUrl?: string) => ({ id, feedUID: 'f', title: `Item ${id}`, link: `https://a.test/${id}`, torrentUrl, isRead: false })
const touch = (on: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: fine)' ? !on : false, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }))

it('ticks an article by a click beside its title, and only one with a torrent', () => {
  touch(false)
  const [onToggle, onOpened] = [vi.fn(), vi.fn()]
  render(<ArticleList articles={[article('1', 'magnet:?1'), article('2')]} onOpened={onOpened} onAdd={() => {}} selected={new Set()} onToggle={onToggle} {...rest} />)
  const rows = screen.getAllByRole('listitem')
  fireEvent.click(rows[1])
  expect(onToggle).not.toHaveBeenCalled()
  fireEvent.click(rows[0], { shiftKey: true })
  expect(onToggle).toHaveBeenLastCalledWith('f\n1', true)
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select Item 1' }))
  expect(onToggle).toHaveBeenCalledTimes(2)
  // The title still opens it.
  fireEvent.click(screen.getByRole('link', { name: 'Item 1' }))
  expect(onOpened).toHaveBeenCalledTimes(1)
  expect(onToggle).toHaveBeenCalledTimes(2)
  vi.unstubAllGlobals()
})

it('on touch screens a tap on the title opens it, and ticks it once ticking has started', () => {
  touch(true)
  const [onToggle, onOpened] = [vi.fn(), vi.fn()]
  const list = (selected: string[]) => <ArticleList articles={[article('1', 'magnet:?1'), article('3', 'magnet:?3')]} onOpened={onOpened} onAdd={() => {}} selected={new Set(selected)} onToggle={onToggle} {...rest} />
  const { rerender } = render(list([]))
  expect(screen.queryByRole('checkbox')).toBeNull()
  fireEvent.click(screen.getByRole('link', { name: 'Item 1' }))
  expect(onOpened).toHaveBeenCalledTimes(1)
  rerender(list(['f\n3']))
  fireEvent.click(screen.getByRole('link', { name: 'Item 1' }))
  expect(onOpened).toHaveBeenCalledTimes(1)
  expect(onToggle).toHaveBeenCalledWith('f\n1', false)
  vi.unstubAllGlobals()
})

it('marks an article whose torrent is already there', () => {
  render(<ArticleList articles={[article('1', 'magnet:?added'), article('2', 'magnet:?2'), article('3')]} onOpened={() => {}} onAdd={() => {}} selected={new Set()} onToggle={() => {}} {...rest} />)
  expect(screen.getAllByRole('img', { name: 'Already added' })).toHaveLength(1)
  expect(screen.getAllByRole('listitem')[0]).toContainElement(screen.getByRole('img', { name: 'Already added' }))
})
