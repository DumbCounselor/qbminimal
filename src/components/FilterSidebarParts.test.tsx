// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { SidebarHeader } from './FilterSidebarParts'

it('never gives the title\'s room to Clear filters', () => {
  render(<SidebarHeader title="Filters" filterButton={null} sidebarFiltered={false} columnFiltered={false} onClearSidebar={() => undefined} onClearColumns={() => undefined} />)
  expect(screen.getByText('Filters').parentElement).toHaveClass('flex-wrap')
})
