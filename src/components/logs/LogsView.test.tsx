// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { qbitClient } from '@/lib/api'
import { LogBadge, type LogRow } from './LogEntryDialog'
import { LogsView } from './LogsView'

it('keeps an exported log\'s address until the browser has read it', async () => {
  vi.spyOn(qbitClient, 'getLogs').mockResolvedValue([{ id: 0, timestamp: 1, type: 1, message: 'qBittorrent started' }])
  const revoke = vi.fn()
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:log', revokeObjectURL: revoke }))
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LogsView /></QueryClientProvider>)
  await screen.findByText('qBittorrent started')
  fireEvent.keyDown(screen.getByRole('button', { name: 'Settings' }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Export logs' }))
  vi.useFakeTimers()
  fireEvent.click(screen.getByRole('button', { name: 'Export' }))
  expect(click).toHaveBeenCalledTimes(1)
  expect(revoke).not.toHaveBeenCalled()
  vi.runAllTimers()
  expect(revoke).toHaveBeenCalledWith('blob:log')
  vi.useRealTimers()
})

it('keeps the search and the levels while another page is open, and exports every match', async () => {
  vi.spyOn(qbitClient, 'getLogs').mockResolvedValue(Array.from({ length: 1200 }, (_, id) => ({ id, timestamp: 1000 + id, type: 1, message: `Entry ${id}` })) as never)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const page = () => render(<QueryClientProvider client={client}><LogsView /></QueryClientProvider>)
  const first = page()
  await screen.findByText('Entry 1199')
  fireEvent.keyDown(screen.getByRole('button', { name: 'Settings' }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Export logs' }))
  expect(screen.getByRole('dialog').textContent).toContain('1,200')
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Entry 7' } })
  first.unmount()
  page()
  expect(screen.getByRole('searchbox')).toHaveValue('Entry 7')
  expect(await screen.findByText('Entry 799')).toBeInTheDocument()
  expect(screen.queryByText('Entry 1199')).toBeNull()
})

it('keeps the full stop of an untranslated message at its end in right-to-left languages', async () => {
  vi.spyOn(qbitClient, 'getLogs').mockResolvedValue([{ id: 0, timestamp: 1, type: 1, message: 'Detected external IP. IP: "203.0.113.7"' }])
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LogsView /></QueryClientProvider>)
  expect((await screen.findByText('Detected external IP.'))).toHaveAttribute('dir', 'ltr')
})

it('never breaks a level inside its word', () => {
  render(<LogBadge row={{ label: 'Warnung', badge: '' } as LogRow} />)
  expect(screen.getByText('Warnung')).toHaveClass('shrink-0')
})
