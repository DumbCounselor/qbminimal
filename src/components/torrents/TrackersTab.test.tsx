// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'

vi.mock('@/lib/api', async (original) => ({ ...await original<typeof import('@/lib/api')>(), qbitClient: {
  getTorrentTrackers: async () => [{ url: 'http://a.test/announce', status: 2, tier: 0, msg: '', num_seeds: 1, num_leeches: 1, num_peers: 1, num_downloaded: 1 }],
  getTorrentWebSeeds: async () => [],
} }))
import { TrackersTab } from './TrackersTab'

it('keeps a tracker\'s new address until it\'s saved or cancelled', async () => {
  render(<QueryClientProvider client={new QueryClient()}><TrackersTab hash="h" /></QueryClientProvider>)
  fireEvent.click(await screen.findByRole('button', { name: /^Edit http/ }))
  fireEvent.change(screen.getByLabelText('Tracker URL'), { target: { value: 'http://b.test/announce' } })
  expect(screen.getByLabelText('Tracker URL')).toHaveValue('http://b.test/announce')
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByLabelText('Tracker URL')).toBeNull()
})
