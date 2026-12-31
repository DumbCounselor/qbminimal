// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import type { Torrent } from '@/types'
import { directionOf, setCatalogForTests, textDirection } from '@/i18n'
import { SettingsView } from '@/components/settings/SettingsView'
import { qbitClient } from '@/lib/api'
import { CardName } from './CardName'
import { PathInput } from './PathInput'

afterEach(() => setCatalogForTests({}, 'en'))

it('knows which languages read right to left', () => {
  expect(textDirection()).toBe('ltr')
  setCatalogForTests({}, 'ar')
  expect(textDirection()).toBe('rtl')
})

it('keeps an English text\'s own direction, and the page\'s for a translated one that starts in Latin letters', () => {
  setCatalogForTests({}, 'he')
  expect(directionOf('Detected external IP.')).toBe('ltr')
  expect(directionOf('IP \u05d7\u05d9\u05e6\u05d5\u05e0\u05d9.')).toBe('rtl')
})

it('cuts a name at its own end, whichever way the page reads', () => {
  render(<CardName torrent={{ hash: 'a', name: 'Fedora' } as Torrent} />)
  expect(screen.getByTitle('Fedora')).toHaveAttribute('dir', 'auto')
})

it('keeps the platform in one piece, where its own order would turn round', async () => {
  vi.spyOn(qbitClient, 'getBuildInfo').mockResolvedValue({ qt: '6', libtorrent: '2', boost: '1', openssl: '3', zlib: '1', bitness: 64, platform: 'linux' })
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SettingsView /></QueryClientProvider>)
  expect((await screen.findByText('linux, 64-bit'))).toHaveAttribute('dir', 'ltr')
})

it('keeps a folder hint\'s first slash at its start', () => {
  setCatalogForTests({}, 'ar')
  render(<QueryClientProvider client={new QueryClient()}><PathInput id="path" value="" known={[]} onChange={() => undefined} placeholder="/downloads" label="Path" /></QueryClientProvider>)
  // Marked, as Firefox doesn't give hints a direction of their own.
  expect(screen.getByPlaceholderText('\u2068/downloads\u2069')).toBeInTheDocument()
})
