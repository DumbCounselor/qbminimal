// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it } from 'vitest'
import type { SearchResult } from '@/types'
import { AddResultsDialog } from './AddResultsDialog'

it('keeps a size in its own order beside right-to-left words', () => {
  const result = { fileName: 'a', fileUrl: 'magnet:?xt=1', fileSize: 754 * 1024 ** 2, nbSeeders: 2, nbLeechers: 1 } as SearchResult
  render(<QueryClientProvider client={new QueryClient()}><AddResultsDialog adding={[result]} busy={false} onClose={() => undefined} onAdd={() => undefined} /></QueryClientProvider>)
  expect(screen.getByText('754 MB').tagName).toBe('BDI')
})
