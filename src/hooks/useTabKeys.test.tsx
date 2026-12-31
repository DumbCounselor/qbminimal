// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTabKeys } from './useTabKeys'

vi.mock('./usePaneKeys', () => ({ isShown: () => true }))
afterEach(cleanup)

function Page() {
  useTabKeys()
  return (
    <section data-pane="details">
      <Tabs defaultValue="a">
        <TabsList><TabsTrigger value="a">Details</TabsTrigger><TabsTrigger value="b">Peers</TabsTrigger></TabsList>
        <TabsContent value="a">About</TabsContent>
        <TabsContent value="b">Addresses</TabsContent>
      </Tabs>
    </section>
  )
}

it('opens a tab of the details with Alt and its number', () => {
  render(<Page />)
  fireEvent.keyDown(document.body, { code: 'Digit2', key: '2', altKey: true })
  expect(screen.getByText('Addresses')).toBeTruthy()
  expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Peers' }))
})
