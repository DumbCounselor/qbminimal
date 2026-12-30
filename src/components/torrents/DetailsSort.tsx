import { ArrowDown, ArrowUp, ArrowUpDown, ListChecks, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { textWidth } from '@/components/TableColumns'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

// Sorting lists: a menu of the fields behind the arrows for cards, and the details' column titles, which
// sort when clicked. Picking the sorted field again turns the order around.
export interface ListSort<F extends string> {
  field: F
  descending: boolean
}

// For screen readers, on the column's title.
export const ariaSort = <F extends string>(sort: ListSort<F> | null, field: F) => (sort?.field !== field ? undefined : sort.descending ? 'descending' : 'ascending')

export function nextSort<F extends string>(sort: ListSort<F>, field: F, descendingFirst = false): ListSort<F> {
  return { field, descending: field === sort.field ? !sort.descending : descendingFirst }
}

// A column's width in the details' tables, in rem: at least `rem`, and up to what its title needs in
// this language with its arrow, as far as the table (in a @container) has room to spare over `from`, shared by `parts` columns.
export function titleWidth(label: string, rem: number, from = 40, parts = 4) {
  // The letters are 0.3px apart; the cell's padding is 16px and the arrow 16px.
  const needed = Math.ceil(textWidth(label.toLocaleUpperCase(), 12) + label.length * 0.3 + 34) / 16
  return needed <= rem ? `${rem}rem` : `clamp(${rem}rem, ${rem}rem + (100cqw - ${from}rem) / ${parts}, ${needed}rem)`
}

// The sort menu of every list of cards: the torrents' and Search's.
// `onReset` goes back to the list's own order; it's greyed out while that's the order shown
// (`isDefault`). Without `marked`, no field has an arrow (the default order isn't picked yet).
export function SortMenu<F extends string>({ fields, sort, onSort, onReset, isDefault, onCardFields, marked = true }: {
  fields: (readonly [F, string])[]
  sort: ListSort<F>
  onSort: (field: F) => void
  onReset?: () => void
  isDefault?: boolean
  // For the torrent cards: opens the choice of what they show.
  onCardFields?: () => void
  marked?: boolean
}) {
  const arrow = sort.descending ? '↓' : '↑'
  const label = t('Sort: {column}', { column: fields.find(([field]) => field === sort.field)?.[1] ?? '' })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="icon" className="size-8" aria-label={label} title={`${label} ${arrow}`}>
          <ArrowUpDown className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[min(60vh,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{t('Sort by')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {fields.map(([field, name]) => (
          <DropdownMenuItem key={field} onClick={() => onSort(field)}>
            {name} {marked && sort.field === field && arrow}
          </DropdownMenuItem>
        ))}
        {onReset && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={isDefault} onClick={onReset}><RotateCcw />{t('Reset sorting')}</DropdownMenuItem>
          </>
        )}
        {onCardFields && <DropdownMenuItem onClick={onCardFields}><ListChecks />{t('Card fields')}</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// A column title in the details that sorts by its column, with an arrow while it does.
export function SortTitle<F extends string>({ field, sort, onSort, children }: { field: F; sort: ListSort<F>; onSort: (field: F) => void; children: string }) {
  const sorted = sort.field === field
  return (
    <button
      type="button"
      onClick={() => onSort(field)}
      title={t('Sort by {label}. Drag to move, or press Alt and an arrow key.', { label: children })}
      // The whole cell sorts, taller for a finger.
      className={cn('flex min-w-0 flex-1 cursor-grab items-center gap-1 uppercase hover:text-foreground active:cursor-grabbing pointer-coarse:py-1.5', sorted && 'text-foreground')}
    >
      {/* Cut only where the column has no room to grow, and then its arrow still shows. */}
      <span className="truncate">{children}</span>
      {sorted && (sort.descending ? <ArrowDown className="size-3 shrink-0" /> : <ArrowUp className="size-3 shrink-0" />)}
    </button>
  )
}
