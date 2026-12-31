// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { toast } from '@/hooks/use-toast'
import { ApiError, qbitClient } from '@/lib/api'
import type { RSSRule } from '@/types'
import { RSSView } from './RSSView'
import { RSSRules } from './RSSRules'

const show = (page: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{page}</QueryClientProvider>)
const lost = () => Promise.reject(new Error('Failed to fetch'))
// The client keeps each method it hands out, so each is replaced once.
const feeds = vi.spyOn(qbitClient, 'getRSS')
const rules = vi.spyOn(qbitClient, 'getRSSRules')
const setRule = vi.spyOn(qbitClient, 'setRSSRule')
beforeEach(() => {
  feeds.mockReset().mockImplementation(lost)
  rules.mockReset().mockImplementation(lost)
  setRule.mockReset().mockResolvedValue(undefined)
})

it('says that the feeds couldn\'t be loaded, not that there are none', async () => {
  show(<RSSView />)
  expect(await screen.findByText('Couldn\'t load RSS')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Feeds' }))
  expect(screen.getByText('Couldn\'t load RSS')).toBeInTheDocument()
  expect(screen.queryByText(/No feeds yet/)).toBeNull()
})

it('offers to add the first feed right where there are none', async () => {
  feeds.mockReset().mockResolvedValue({ feeds: [], folders: [], articles: {} })
  show(<RSSView />)
  expect(await screen.findByText('No feeds yet.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Add feed' }))
  expect(await screen.findByRole('dialog', { name: 'Add feed' })).toBeInTheDocument()
})

it('says that the rules are loading, or couldn\'t be loaded, not that there are none', async () => {
  let fail = () => {}
  rules.mockImplementation(() => new Promise((_, reject) => { fail = () => reject(new Error('Failed to fetch')) }))
  show(<RSSRules />)
  expect(screen.getByText('Loading...')).toBeInTheDocument()
  fail()
  expect(await screen.findByText('Couldn\'t load RSS')).toBeInTheDocument()
  expect(screen.queryByText(/No rules configured/)).toBeNull()
})

it('does not replace a rule that was made elsewhere with a new one of the same name', async () => {
  rules.mockResolvedValueOnce({})
  show(<RSSRules />)
  await screen.findByText(/No rules configured/)
  rules.mockResolvedValue({ Shows: { enabled: true, mustContain: 'theirs' } as RSSRule })
  await userEvent.click(screen.getByRole('button', { name: 'Add rule' }))
  await userEvent.type(screen.getByLabelText('Name'), 'Shows{Enter}')
  await waitFor(() => expect(rules).toHaveBeenCalledTimes(2))
  await new Promise(resolve => { setTimeout(resolve, 30) })
  expect(setRule).not.toHaveBeenCalled()
})

it('says so when qBittorrent before 5.2 did not add an article it already has', async () => {
  const feed = { uid: 'u', path: 'Feed', title: 'Feed', url: 'https://a.test/rss' }
  const article = { id: '1', feedUID: 'u', title: 'Article one', torrentUrl: 'magnet:?xt=urn:btih:1', date: '', isRead: false }
  feeds.mockReset().mockResolvedValue({ feeds: [{ ...feed, articles: [article] }], folders: [], articles: { u: [article] } } as never)
  const add = vi.spyOn(qbitClient, 'addTorrents').mockResolvedValue('Fails.' as never)
  const read = vi.spyOn(qbitClient, 'markAsRead').mockResolvedValue(undefined as never)
  const [good, bad] = [vi.spyOn(toast, 'success'), vi.spyOn(toast, 'error')]
  show(<RSSView />)
  await screen.findAllByText('Article one')
  await userEvent.click(screen.getByRole('button', { name: 'Add Article one' }))
  // The dialog stays open for another try.
  const send = () => userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add torrent' }))
  await send()
  await waitFor(() => expect(bad).toHaveBeenCalled())
  expect(good).not.toHaveBeenCalled()
  expect(read).not.toHaveBeenCalled()
  // Newer ones answer 409 with "Conflict" only.
  add.mockRejectedValueOnce(new ApiError(409, 'Conflict'))
  await send()
  await waitFor(() => expect(bad).toHaveBeenLastCalledWith('Couldn\'t add the torrent', { description: expect.stringMatching(/may already be in your list/) }))
  // One that was added counts as read.
  add.mockResolvedValue('Ok.' as never)
  await send()
  await waitFor(() => expect(read).toHaveBeenCalledWith('Feed', '1'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('says that rules download nothing while automatic downloading is off', async () => {
  rules.mockResolvedValue({})
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(['preferences'], { rss_auto_downloading_enabled: false, rss_processing_enabled: true })
  render(<QueryClientProvider client={client}><RSSRules /></QueryClientProvider>)
  expect(screen.getByText(/^Automatic downloading is off/)).toBeInTheDocument()
  client.setQueryData(['preferences'], { rss_auto_downloading_enabled: true })
  await waitFor(() => expect(screen.queryByText(/^Automatic downloading is off/)).toBeNull())
})

it('selects all articles with Ctrl+A, only those with a torrent, and clears them with Esc', async () => {
  const article = (id: string, torrentUrl?: string) => ({ id, feedUID: 'f', title: `Item ${id}`, torrentUrl, isRead: false })
  feeds.mockReset().mockResolvedValue({ feeds: [{ uid: 'f', path: 'News', url: 'https://a.test/feed', title: 'News', unreadCount: 3, hasError: false }], folders: [], articles: { f: [article('1', 'magnet:?1'), article('2', 'magnet:?2'), article('3')] } })
  show(<RSSView />)
  await screen.findByText('Item 1')
  await userEvent.keyboard('{Control>}a{/Control}')
  expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(2)
  await userEvent.keyboard('{Escape}')
  expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0)
})

it('shows every feed\'s articles once, reads one in each feed that has it, and hides read ones', async () => {
  const feed = (uid: string) => ({ uid, path: `Path ${uid}`, url: `https://a.test/${uid}`, title: `Feed ${uid}`, unreadCount: 1, hasError: false })
  const article = (feedUID: string, id: string, title: string, isRead = false) => ({ id, feedUID, title, url: `https://a.test/${title}`, torrentUrl: `magnet:?${title}`, isRead })
  feeds.mockReset().mockResolvedValue({ feeds: [feed('a'), feed('b')], folders: [], articles: { a: [article('a', '1', 'Both'), article('a', '2', 'Old', true)], b: [article('b', '1', 'Both'), article('b', '2', 'Same id')] } })
  const read = vi.spyOn(qbitClient, 'markAsRead').mockReset().mockResolvedValue(undefined as never)
  show(<RSSView />)
  expect(await screen.findByRole('option', { name: 'All feeds (2)' })).toHaveProperty('selected', true)
  expect(screen.getAllByText('Both')).toHaveLength(1)
  expect(screen.getAllByText('Old')).toHaveLength(1)
  await userEvent.click(screen.getByRole('button', { name: 'Unread only' }))
  expect(screen.queryByText('Old')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Actions for Both' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Mark as read' }))
  expect(read.mock.calls).toEqual([['Path a', '1'], ['Path b', '1']])
  // A rule from it starts with its title and both feeds, for the user to save.
  await userEvent.click(screen.getByRole('button', { name: 'Actions for Both' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Create download rule' }))
  const dialog = await screen.findByRole('dialog', { name: 'Add rule' })
  expect(within(dialog).getByLabelText('Must contain')).toHaveValue('Both')
  expect(within(dialog).getByRole('checkbox', { name: 'All feeds' })).toBeChecked()
  expect(setRule).not.toHaveBeenCalled()
})

it('switches a rule off as it is now, not as the page read it', async () => {
  rules.mockResolvedValue({ Shows: { enabled: true, mustContain: 'one' } as RSSRule })
  show(<RSSRules />)
  const toggle = await screen.findByRole('switch', { name: 'Shows' })
  rules.mockResolvedValue({ Shows: { enabled: true, mustContain: 'changed' } as RSSRule })
  await userEvent.click(toggle)
  await waitFor(() => expect(setRule).toHaveBeenCalledWith('Shows', { enabled: false, mustContain: 'changed' }))
})

it('shows an article as read before qBittorrent answers, and as unread again when it refuses', async () => {
  const article = (id: string) => ({ id, feedUID: 'f', title: `Item ${id}`, torrentUrl: `magnet:?${id}`, isRead: false })
  feeds.mockReset().mockResolvedValue({ feeds: [{ uid: 'f', path: 'News', url: 'https://a.test/feed', title: 'News', unreadCount: 2, hasError: false }], folders: [], articles: { f: [article('1'), article('2')] } })
  let refuse = () => {}
  vi.spyOn(qbitClient, 'markAsRead').mockReset().mockReturnValue(new Promise((_resolve, reject) => { refuse = () => reject(new Error('refused')) }))
  show(<RSSView />)
  await userEvent.click(await screen.findByRole('button', { name: 'Actions for Item 1' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Mark as read' }))
  await waitFor(() => expect(screen.getByRole('option', { name: 'News (1)' })).toBeInTheDocument())
  expect(screen.getAllByLabelText('Unread')).toHaveLength(1)
  refuse()
  await waitFor(() => expect(screen.getByRole('option', { name: 'News (2)' })).toBeInTheDocument())
})

it('switches a second rule while the first is still being saved', async () => {
  rules.mockResolvedValue({ One: { enabled: true } as RSSRule, Two: { enabled: true } as RSSRule })
  let answer = () => {}
  setRule.mockReset().mockReturnValueOnce(new Promise<undefined>(resolve => { answer = () => resolve(undefined) })).mockResolvedValue(undefined)
  show(<RSSRules />)
  await userEvent.click(await screen.findByRole('switch', { name: 'One' }))
  await waitFor(() => expect(setRule).toHaveBeenCalledOnce())
  await userEvent.click(screen.getByRole('switch', { name: 'Two' }))
  expect(screen.getByRole('switch', { name: 'Two' })).not.toBeChecked()
  expect(screen.getByRole('switch', { name: 'Two' })).toHaveFocus()
  answer()
  await waitFor(() => expect(setRule.mock.calls.map(([name, rule]) => [name, rule.enabled])).toEqual([['One', false], ['Two', false]]))
})
