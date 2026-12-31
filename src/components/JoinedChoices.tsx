import type { LucideIcon } from 'lucide-react'
import { useSlidingMark } from '@/hooks/useSlidingMark'
import { cn } from '@/lib/utils'

const SLIDE_MS = 180

// A few choices as one control, such as the theme: the highlight slides to the one chosen. As tall as
// the other buttons, and only as wide as its names. Where they don't all fit in a row, they wrap.
export function JoinedChoices<V extends string | boolean>({ label, options, current, icons = true, onChange }: {
  label: string
  options: readonly { value: V; label: string; icon: LucideIcon }[]
  current: V
  // Off where the names alone fit in a row.
  icons?: boolean
  onChange: (value: V) => void
}) {
  const markRef = useSlidingMark(current, SLIDE_MS, (start, end, mark) => {
    const { left, right } = getComputedStyle(mark)
    return [
      { left: `${start.left - end.left + parseFloat(left)}px`, right: `${end.right - start.right + parseFloat(right)}px` },
      { left, right },
    ]
  })

  return (
    // Its own layer, so the highlight slides below the names.
    <div role="group" aria-label={label} className="isolate flex flex-wrap justify-end rounded-lg bg-muted">
      {options.map(({ value, label: name, icon: Icon }) => {
        const chosen = current === value
        return (
          <button
            key={String(value)}
            type="button"
            aria-pressed={chosen}
            onClick={() => onChange(value)}
            className={cn('relative flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap outline-hidden focus-visible:ring-[3px] focus-visible:ring-ring/50', !chosen && 'text-muted-foreground hover:text-foreground')}
          >
            <span
              aria-hidden
              ref={markRef(value)}
              className={cn('absolute inset-0.5 -z-1 rounded-md border bg-card dark:border-input dark:bg-muted-hover', !chosen && 'invisible')}
            />
            {icons && <Icon aria-hidden className="size-3.5 shrink-0" />}
            {name}
          </button>
        )
      })}
    </div>
  )
}
