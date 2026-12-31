import type { ReactNode } from 'react'
import { ColumnsContextMenu } from '@/components/ColumnMenuItems'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import type { useDetailsColumns, useDetailsTable } from '@/hooks/useDetailsTable'
import { cn } from '@/lib/utils'
import { ariaSort, SortTitle, type ListSort } from './DetailsSort'

const HEAD_CELL = 'relative truncate px-2 py-1 text-start text-xs font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase'

// The table of Peers and of Trackers: titles that sort, move, resize and open the Columns menu on a right-click,
// and a last column for each row's buttons, named by `end` for screen readers. `children` are the rows.
export function DetailsTable<F extends string>({ layout, menu, fields, labels, hints, sort, onSort, end, children }: {
  layout: ReturnType<typeof useDetailsColumns<F>>
  menu: ReturnType<ReturnType<typeof useDetailsTable<F>>['columnsMenu']>
  fields: readonly F[]
  labels: Record<F, string>
  hints?: Partial<Record<F, string>>
  // None until a title is clicked.
  sort: ListSort<F> | null
  onSort: (field: F) => void
  end: string
  children: ReactNode
}) {
  const { frame, handle, titleProps, style, colgroup } = layout
  return (
    <div ref={frame} className="relative overflow-x-auto">
      <table className="table-fixed text-xs" style={style}>
        {colgroup}
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <thead>
              <tr className="border-b">
                {fields.map(field => (
                  <th key={field} {...titleProps(field)} aria-sort={ariaSort(sort, field)} className={cn(HEAD_CELL, titleProps(field).className)} title={hints?.[field]}>
                    <SortTitle field={field} sort={sort ?? { field: '' as F, descending: false }} onSort={onSort}>{labels[field]}</SortTitle>{handle(field, labels[field])}
                  </th>
                ))}
                <th className={HEAD_CELL}><span className="sr-only">{end}</span></th>
              </tr>
            </thead>
          </ContextMenuTrigger>
          <ColumnsContextMenu {...menu} />
        </ContextMenu>
        <tbody translate="no">{children}</tbody>
      </table>
    </div>
  )
}
