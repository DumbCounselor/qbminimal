// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Field } from './SavePathField'

it('leaves no room for the invisible list of suggestions below a field', () => {
  const { container } = render(<Field label="Tags" htmlFor="tags"><input id="tags" /><datalist /></Field>)
  // space-y gives every child but the last a margin, and the list is the last one.
  expect(container.querySelector('datalist')!.parentElement!.className).not.toContain('space-y')
})
