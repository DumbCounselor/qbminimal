// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { FeedTree } from './FeedTree'

vi.mock('@/hooks/useApi', () => ({ useApiFeature: () => true }))
const feed = { uid: 'f', path: 'News', url: 'https://a.test', title: 'News', unreadCount: 0 }
const rest = { folders: [], selected: '', onSelect: () => {}, onRefresh: () => {}, onMarkRead: () => {}, onPrompt: () => {} }

// Both notes stood right after each other: "Refreshing...Couldn't fetch".
it('says only that a failed feed is being fetched again', () => {
  const { rerender } = render(<FeedTree feeds={[{ ...feed, hasError: true, isLoading: true }]} {...rest} />)
  expect(screen.getByText('Refreshing...')).toBeTruthy()
  expect(screen.queryByText("Couldn't fetch")).toBeNull()
  rerender(<FeedTree feeds={[{ ...feed, hasError: true, isLoading: false }]} {...rest} />)
  expect(screen.getByText("Couldn't fetch")).toBeTruthy()
})
