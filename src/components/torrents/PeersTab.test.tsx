// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { setIncognito } from '@/lib/incognito'

vi.mock('@/lib/api', () => ({ qbitClient: {
  getTorrentPeers: vi.fn(async () => ({ rid: 1, showFlags: true, peers: { '203.0.113.5:6881': { ip: '203.0.113.5', port: 6881, client: 'x', progress: 0.9999, files: 'Secret name.mkv' }, 'abc.b32.i2p': { client: 'i2p-client', progress: 0.5 } } })),
  banPeers: vi.fn(async () => undefined),
} }))
import { qbitClient } from '@/lib/api'
import { PeersTab } from './PeersTab'

afterEach(() => setIncognito(false))

it.each([[false, 1], [true, 0]])('names a peer\'s files in their column unless incognito mode is on (%s)', async (on, shown) => {
  localStorage.setItem('qbminimal.detailsTables', JSON.stringify({ peers: { hidden: [] } }))
  setIncognito(on)
  render(<QueryClientProvider client={new QueryClient()}><PeersTab hash="h" /></QueryClientProvider>)
  await screen.findByText('203.0.113.5')
  expect(screen.queryAllByText('Secret name.mkv')).toHaveLength(shown)
  localStorage.clear()
})

it('shows 100% only for a peer that has everything', async () => {
  render(<QueryClientProvider client={new QueryClient()}><PeersTab hash="h" /></QueryClientProvider>)
  expect(await screen.findByText(/99\.9%/)).toBeInTheDocument()
  expect(screen.queryByText(/100%/)).not.toBeInTheDocument()
})

it('offers to ban only peers with an IP address, as qBittorrent bans no others', async () => {
  render(<QueryClientProvider client={new QueryClient()}><PeersTab hash="h" /></QueryClientProvider>)
  await screen.findByText(/i2p-client/)
  expect(screen.getAllByRole('button', { name: /^Ban / }).map(button => button.getAttribute('aria-label'))).toEqual(['Ban 203.0.113.5'])
})

it('says which column the peers are sorted by', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {} }))
  render(<QueryClientProvider client={new QueryClient()}><PeersTab hash="h" /></QueryClientProvider>)
  const title = await screen.findByRole('button', { name: 'Client' })
  expect(title.closest('th')).not.toHaveAttribute('aria-sort')
  fireEvent.click(title)
  expect(title.closest('th')).toHaveAttribute('aria-sort', 'ascending')
  fireEvent.click(title)
  expect(title.closest('th')).toHaveAttribute('aria-sort', 'descending')
  vi.unstubAllGlobals()
})

it('keeps asking about a ban when the peer disconnects meanwhile', async () => {
  const client = new QueryClient()
  render(<QueryClientProvider client={client}><PeersTab hash="h" /></QueryClientProvider>)
  fireEvent.click(await screen.findByRole('button', { name: 'Ban 203.0.113.5' }))
  vi.mocked(qbitClient.getTorrentPeers).mockResolvedValueOnce({ rid: 2, showFlags: true, peers: {} } as never)
  await act(() => client.refetchQueries())
  await waitFor(() => expect(screen.queryByText('x')).toBeNull())
  fireEvent.click(screen.getByRole('button', { name: 'Ban' }))
  await waitFor(() => expect(qbitClient.banPeers).toHaveBeenCalledWith(['203.0.113.5:6881']))
})

it('sorts client versions by number, 4.9 before 4.10', async () => {
  vi.mocked(qbitClient.getTorrentPeers).mockResolvedValue({ rid: 1, showFlags: true, peers: Object.fromEntries(['4.10', '4.9', '4.1'].map((version, i) => [`203.0.113.${i}:1`, { ip: `203.0.113.${i}`, client: `Client/${version}` }])) } as never)
  render(<QueryClientProvider client={new QueryClient()}><PeersTab hash="h" /></QueryClientProvider>)
  fireEvent.click(await screen.findByRole('button', { name: 'Client' }))
  expect(screen.getAllByText(/^Client\/4/).map(cell => cell.textContent)).toEqual(['Client/4.1', 'Client/4.9', 'Client/4.10'])
})

it('starts a number with the largest and a name from A, as Content and Trackers do', async () => {
  render(<QueryClientProvider client={new QueryClient()}><PeersTab hash="h" /></QueryClientProvider>)
  const progress = await screen.findByRole('button', { name: 'Progress' })
  fireEvent.click(progress)
  expect(progress.closest('th')).toHaveAttribute('aria-sort', 'descending')
  const address = screen.getByRole('button', { name: 'IP address' })
  fireEvent.click(address)
  expect(address.closest('th')).toHaveAttribute('aria-sort', 'ascending')
})
