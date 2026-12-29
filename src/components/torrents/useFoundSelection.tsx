import { useMemo, useState, type ReactNode } from 'react'
import { Download, ListChecks, X } from 'lucide-react'
import { useRemembered } from '@/hooks/useRemembered'
import { useSelection } from '@/hooks/useSelection'
import { useSelectionKeys } from '@/hooks/useSelectionKeys'
import { modKey } from '@/lib/shortcutKeys'
import { BarButton, SelectionBar } from './SelectionBar'
import { t } from '@/i18n'

// The ticks of a list of torrents found elsewhere (search results, RSS articles) with its keys and
// bar, which adds them. Kept while another page shows, and only for the search or feed (`source`)
// they were ticked in.
export function useFoundSelection<T>({ memory, source, items, keyOf, label, onAdd, actions }: {
  // What it's remembered under.
  memory: string
  // Undefined while it isn't known yet, which keeps the ticks.
  source: string | number | null | undefined
  // Those shown that can be added, in their order. The others stay ticked for when they show again,
  // but aren't counted or added meanwhile.
  items: readonly T[]
  keyOf: (item: T) => string
  // Names the bar for screen readers.
  label: string
  onAdd: (items: T[]) => void
  // More buttons for the ticked ones.
  actions?: (items: T[]) => ReactNode
}) {
  const keys = useMemo(() => items.map(keyOf), [items, keyOf])
  const selection = useSelection(keys, `${memory}.selected`)
  const [selectedFor, setSelectedFor] = useRemembered(`${memory}.selectedFor`, source)
  if (source !== undefined && source !== selectedFor) {
    setSelectedFor(source)
    if (selection.selected.size) selection.clear()
  }
  const ticked = useMemo(() => items.filter(item => selection.selected.has(keyOf(item))), [items, keyOf, selection.selected])
  const selectAll = () => selection.replace(keys)
  useSelectionKeys({ canSelect: keys.length > 0, hasSelection: ticked.length > 0, selectAll, clear: selection.clear })
  const [barWidth, setBarWidth] = useState<number>()
  const [inHeader, setInHeader] = useState(false)
  const bar = (inHeader: boolean, centered: boolean) => ticked.length > 0 && (
    <SelectionBar
      label={label}
      inHeader={inHeader}
      centered={centered}
      onWidth={setBarWidth}
      onPlace={setInHeader}
      count={ticked.length}
      total={items.length}
      trailing={(
        <>
          <BarButton label={t('Add')} tone="blue" onClick={() => onAdd(ticked)}><Download className="size-4" /></BarButton>
          {actions?.(ticked)}
          <BarButton label={t('Select all')} keys={modKey('A')} disabled={ticked.length === items.length} onClick={selectAll}><ListChecks className="size-4" /></BarButton>
          <BarButton label={t('Clear selection')} keys="Esc" onClick={selection.clear}><X className="size-4" /></BarButton>
        </>
      )}
    />
  )
  // What the list needs. The same one until the ticks change, so it isn't drawn again for nothing.
  const list = useMemo(() => ({
    selected: selection.selected,
    // With Shift, everything from the last one picked.
    toggle: (key: string, range: boolean) => (range ? selection.extendTo(key) : selection.toggle(key)),
    replace: selection.replace,
    clear: selection.clear,
  }), [selection])
  // `floating`: the bar lies above the tab bar, and the list keeps room for it at its end.
  return { list, remove: selection.remove, bar, barWidth, floating: ticked.length > 0 && !inHeader }
}

export type FoundSelection = ReturnType<typeof useFoundSelection>['list']
