import { useEffect } from 'react'
import { useRemembered } from '@/hooks/useRemembered'
import { readPlace, writePlace } from '@/lib/storage'

// The open section of a page: the first one at first, kept while another page shows and through a reload.
export function useSection<T extends string>(key: string, sections: readonly { id: T }[]) {
  const stored = `qbminimal.${key}`
  const [section, setSection] = useRemembered<T>(key, () => readPlace(stored, sections.map(({ id }) => id), sections[0].id))
  useEffect(() => writePlace(stored, section), [stored, section])
  return [section, setSection] as const
}
