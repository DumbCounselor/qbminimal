import type { ComponentProps, ReactNode } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'

// A tick box with its label beside it, as the forms and lists have them. The label holds the box, so
// a click anywhere in it counts, also between the two or when the mouse moves from one to the other.
export function CheckField({ id, label, checked, disabled, className, onChange }: { id?: string; label: ReactNode; checked: ComponentProps<typeof Checkbox>['checked']; disabled?: boolean; className?: string; onChange: (checked: boolean) => void }) {
  return (
    // Relative keeps the tick box's hidden input in here: it would stretch a dialog whose fields scroll.
    <label className={cn('relative flex w-fit max-w-full items-center gap-2 text-sm leading-tight select-none', className)}>
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(value) => onChange(value === true)} />
      <span className={cn('flex min-w-0 flex-1 items-center gap-2', disabled && 'cursor-not-allowed opacity-50')}>{label}</span>
    </label>
  )
}
