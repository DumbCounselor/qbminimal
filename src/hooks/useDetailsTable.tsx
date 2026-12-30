import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { fittedWidth, moveInOrder, useColumnDrag, useColumnResize } from '@/components/TableColumns'
import { loadDetailsTable, MIN_DETAILS_WIDTH, saveDetailsTable, type DetailsTable } from '@/lib/detailsTables'
import { textScale } from '@/lib/textSize'

// The order and columns of one of the details' lists, the same for every torrent. `extra` are the columns that
// show only once chosen.
export function useDetailsTable<F extends string>(name: string, fields: readonly F[], extra: readonly F[] = []) {
  const [table, setTable] = useState(() => loadDetailsTable(name, fields))
  const change = (part: Partial<DetailsTable<F>>) => {
    const next = { ...table, ...part }
    setTable(next)
    saveDetailsTable(name, next)
  }
  const order = table.order ?? fields
  const hidden = table.hidden ?? extra
  const move = (field: F, target: F) => change({ order: moveInOrder(order, field, target) })
  return {
    sort: table.sort,
    setSort: (sort: DetailsTable<F>['sort']) => change({ sort }),
    widths: table.widths,
    setWidth: (field: F, width: number) => change({ widths: { ...table.widths, [field]: Math.round(width) } }),
    // The columns shown, in order.
    shown: order.filter(field => !hidden.includes(field)),
    moveColumn: move,
    // For the Columns button and the titles' right-click menu; `offered` leaves out what this qBittorrent has not.
    columnsMenu: (labels: Record<F, string>, locked: F, offered: (field: F) => boolean = () => true) => ({
      columns: {
        order: order.filter(offered),
        shown: (field: F) => !hidden.includes(field),
        locked,
        label: (field: F) => labels[field],
        onToggle: (field: F) => change({ hidden: hidden.includes(field) ? hidden.filter(other => other !== field) : [...hidden, field] }),
        onMove: move,
      },
      // Every column as it first was; greyed out while they are.
      onReset: () => change({ widths: {}, hidden: undefined, order: undefined }),
      isDefault: !Object.keys(table.widths).length && !table.hidden && !table.order,
      onResetSort: () => change({ sort: null }),
      sortIsDefault: !table.sort,
    }),
  }
}

// Columns resized from their titles' end edge and moved by dragging the titles, as in the torrent table. The
// one without a `width` takes the room the others leave, at least `first`, until it's resized itself. `end`
// is the buttons' column.
export function useDetailsColumns<F extends string>({ widths, setWidth, moveColumn }: Pick<ReturnType<typeof useDetailsTable<F>>, 'widths' | 'setWidth' | 'moveColumn'>, columns: { field: F; width?: string }[], end: string, first = '8rem') {
  const frame = useRef<HTMLDivElement>(null)
  const scale = textScale()
  const indexOf = (field: F) => columns.findIndex(column => column.field === field)
  const resize = useColumnResize<F>({
    widthOf: field => frame.current?.querySelector<HTMLElement>(`[data-column="${field}"]`)?.offsetWidth ?? 0,
    minWidthOf: () => MIN_DETAILS_WIDTH * scale,
    onResize: (field, width) => setWidth(field, width / scale),
    onFit: field => {
      const width = fittedWidth(frame.current, indexOf(field))
      if (width) setWidth(field, width / scale)
    },
  })
  const drag = useColumnDrag<F>({ keys: columns.map(({ field }) => field), onMove: moveColumn })
  const widthOf = ({ field, width }: { field: F; width?: string }) =>
    (resize.resizing?.key === field ? `${resize.resizing.width}px` : widths[field] ? `${widths[field] * scale}px` : width)
  const shown = columns.map(widthOf)
  return {
    frame,
    handle: resize.handle,
    // For each title. Alt and an arrow on it moves the column, with Shift it changes its width.
    titleProps: (field: F) => ({ ...drag.titleProps(field), onKeyDown: (e: KeyboardEvent<HTMLElement>) => { drag.onTitleKey(e, field); resize.onKey(e, field) } }),
    // Wider than the panel once the columns are, which then scrolls sideways.
    style: { width: `max(100%, calc(${[...shown.map(width => width ?? first), end].join(' + ')}))` } as CSSProperties,
    // The same widths for rows that are grids, not a table's.
    grid: shown.map(width => width ?? `minmax(${first}, 1fr)`).join(' '),
    colgroup: (
      <colgroup>
        {columns.map(({ field }, i) => <col key={field} style={{ width: shown[i] }} />)}
        <col style={{ width: end }} />
        {/* Takes the room left over once every column has a width of its own. */}
        {shown.every(Boolean) && <col />}
      </colgroup>
    ),
  }
}
