// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, it, vi } from 'vitest'
import { toast } from '@/hooks/use-toast'
import { qbitClient } from '@/lib/api'
import type { TorrentFile } from '@/types'
import { MultiRenameDialog } from './MultiRenameDialog'

const renameFile = vi.spyOn(qbitClient, 'renameFile')
const renameFolder = vi.spyOn(qbitClient, 'renameFolder')
const success = vi.spyOn(toast, 'success').mockReturnValue('')
const error = vi.spyOn(toast, 'error').mockReturnValue('')
const onOpenChange = vi.fn()

beforeEach(() => {
  for (const mock of [renameFile, renameFolder]) mock.mockReset().mockResolvedValue(undefined)
  for (const mock of [success, error, onOpenChange]) mock.mockClear()
  const files = ['Show old/one old.txt', 'Show old/two.txt'].map((name, index) => ({ index, name })) as TorrentFile[]
  render(<QueryClientProvider client={new QueryClient()}><MultiRenameDialog hash="h" files={files} open onOpenChange={onOpenChange} /></QueryClientProvider>)
})

const replace = async (find: string, by: string) => {
  await userEvent.type(screen.getByLabelText('Find'), find)
  if (by) await userEvent.type(screen.getByLabelText('Replace with'), by)
}
const preview = () => screen.queryAllByRole('listitem').map(item => item.textContent)

it('shows the new names before anything changes, and only those that change', async () => {
  expect(screen.getByRole('button', { name: 'Rename' })).toBeDisabled()
  await replace('old', 'new')
  expect(preview()).toEqual(['one old.txtone new.txt'])
  await userEvent.click(screen.getByRole('checkbox', { name: 'Folders' }))
  expect(preview()).toHaveLength(2)
  expect(preview()).toContain('Show oldShow new')
  expect(renameFile).not.toHaveBeenCalled()
  expect(renameFolder).not.toHaveBeenCalled()
})

it('sends each new name, says how many, and closes', async () => {
  await replace('.txt', '.md')
  await userEvent.click(screen.getByRole('button', { name: 'Rename 2' }))
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  expect(renameFile.mock.calls).toEqual(expect.arrayContaining([
    ['h', 'Show old/one old.txt', 'Show old/one old.md'],
    ['h', 'Show old/two.txt', 'Show old/two.md'],
  ]))
  expect(renameFile).toHaveBeenCalledTimes(2)
  expect(success).toHaveBeenCalledWith('Renamed: 2')
})

it('renames nothing when two files would get the same name', async () => {
  await userEvent.click(screen.getByRole('checkbox', { name: 'Use regular expressions' }))
  await replace('^.*$', 'same.txt')
  expect(screen.getByRole('alert')).toHaveTextContent('Can\'t rename')
  expect(screen.getByRole('button', { name: 'Rename 2' })).toBeDisabled()
})

it('reports a refused rename and stays open for another try', async () => {
  renameFile.mockRejectedValue(new Error('refused'))
  await replace('one', 'uno')
  await userEvent.click(screen.getByRole('button', { name: 'Rename 1' }))
  await waitFor(() => expect(error).toHaveBeenCalledWith('Failed to rename file', expect.anything()))
  expect(success).not.toHaveBeenCalled()
  expect(onOpenChange).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Find')).toHaveValue('one')
})
