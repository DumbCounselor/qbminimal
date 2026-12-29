import { useRef, useState, type CSSProperties } from 'react'
import { fittedWidth, useColumnResize } from '@/components/TableColumns'
import { loadDetailsTable, MIN_DETAILS_WIDTH, saveDetailsTable, type DetailsTable } from '@/lib/detailsTables'
import { textScale } from '@/lib/textSize'

// The order and column widths of one of the details' lists, the same for every torrent.
export function useDetailsTable<F extends string>(name: string, fields: readonly F[]) {
  const [table, setTable] = useState(() => loadDetailsTable(name, fields))
  const change = (part: Partial<DetailsTable<F>>) => {
    const next = { ...table, ...part }
    setTable(next)
    saveDetailsTable(name, next)
  }
  return {
    sort: table.sort,
    setSort: (sort: DetailsTable<F>['sort']) => change({ sort }),
    widths: table.widths,
    setWidth: (field: F, width: number) => change({ widths: { ...table.widths, [field]: Math.round(width) } }),
    // Back to the widths that fit the titles, or nothing where none was changed.
    resetWidths: Object.keys(table.widths).length ? () => change({ widths: {} }) : undefined,
  }
}

// Columns resized from their titles' end edge, as in the torrent table. The first takes the room the
// others leave until it's resized itself; `width` is another's own. `end` is the buttons' column.
export function useDetailsColumns<F extends string>({ widths, setWidth }: Pick<ReturnType<typeof useDetailsTable<F>>, 'widths' | 'setWidth'>, columns: { field: F; width?: string }[], end: string) {
  const frame = useRef<HTMLDivElement>(null)
  const scale = textScale()
  const indexOf = (field: F) => columns.findIndex(column => column.field === field)
  const resize = useColumnResize<F>({
    widthOf: field => frame.current?.querySelectorAll<HTMLElement>('thead th')[indexOf(field)]?.offsetWidth ?? 0,
    minWidthOf: () => MIN_DETAILS_WIDTH * scale,
    onResize: (field, width) => setWidth(field, width / scale),
    onFit: field => {
      const width = fittedWidth(frame.current, indexOf(field))
      if (width) setWidth(field, width / scale)
    },
  })
  const widthOf = ({ field, width }: { field: F; width?: string }) =>
    (resize.resizing?.key === field ? `${resize.resizing.width}px` : widths[field] ? `${widths[field] * scale}px` : width)
  const shown = columns.map(widthOf)
  const resized = !!resize.resizing || Object.keys(widths).length > 0
  return {
    frame,
    handle: resize.handle,
    // Wider than the panel once the columns are, which then scrolls sideways.
    style: { width: resized ? `max(100%, calc(${[...shown.map(width => width ?? '8rem'), end].join(' + ')}))` : '100%' } as CSSProperties,
    colgroup: (
      <colgroup>
        {columns.map(({ field }, i) => <col key={field} style={{ width: shown[i] }} />)}
        <col style={{ width: end }} />
        {/* Takes the room left over once the first column has a width of its own. */}
        {shown[0] && <col />}
      </colgroup>
    ),
  }
}
