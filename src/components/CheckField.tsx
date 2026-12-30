import { useRef, type ComponentProps, type ReactNode, type TouchEvent } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'

// How far a finger may slide and still tap.
const TAP_SLIDE = 10

// A finger's taps, counted as it lifts. The browser's own click for a tap gets lost when the next one
// comes while the page is busy, or before the finger before it has lifted; the touch never does.
// Array.from, as a list of touches can't be looped over everywhere.
function useTaps(onTap: () => void) {
  const starts = useRef(new Map<number, { x: number; y: number }>())
  return {
    onTouchStart: (e: TouchEvent) => { for (const touch of Array.from(e.changedTouches)) starts.current.set(touch.identifier, { x: touch.clientX, y: touch.clientY }) },
    onTouchCancel: (e: TouchEvent) => { for (const touch of Array.from(e.changedTouches)) starts.current.delete(touch.identifier) },
    onTouchEnd: (e: TouchEvent) => {
      for (const touch of Array.from(e.changedTouches)) {
        const start = starts.current.get(touch.identifier)
        starts.current.delete(touch.identifier)
        // One that can't be cancelled belongs to a scroll.
        if (!start || !e.cancelable || Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > TAP_SLIDE) continue
        // No click after it, which would undo it.
        e.preventDefault()
        onTap()
      }
    },
  }
}

// A tick box with its label beside it, as the forms and lists have them. The label holds the box, so
// a click anywhere in it counts, also between the two or when the mouse moves from one to the other.
export function CheckField({ id, label, checked, disabled, className, onChange }: { id?: string; label: ReactNode; checked: ComponentProps<typeof Checkbox>['checked']; disabled?: boolean; className?: string; onChange: (checked: boolean) => void }) {
  // A dash turns into a tick, as with a click.
  const taps = useTaps(() => { if (!disabled) onChange(checked !== true) })
  return (
    // Relative keeps the tick box's hidden input in here: it would stretch a dialog whose fields scroll.
    <label {...taps} className={cn('relative flex w-fit max-w-full items-center gap-2 text-sm leading-none select-none', className)}>
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(value) => onChange(value === true)} />
      <span className={cn('flex min-w-0 flex-1 items-center gap-2', disabled && 'cursor-not-allowed opacity-50')}>{label}</span>
    </label>
  )
}
