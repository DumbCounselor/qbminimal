import { Button } from '@/components/ui/button'
import { useSlidingMark } from '@/hooks/useSlidingMark'
import { cn } from '@/lib/utils'

const SLIDE_MS = 150

// A page's section buttons, as on Settings, Add and RSS: the open one in bold with a line below it.
// Narrow buttons, so Settings' nine fit in two rows on a phone.
export function SectionNav<I extends string>({ label, sections, current, onChange, className }: {
  label: string
  sections: readonly { id: I; title: string }[]
  current: I
  onChange: (id: I) => void
  className?: string
}) {
  const lineRef = useSlidingMark(current, SLIDE_MS, (start, end) => {
    const middle = (box: DOMRect) => box.left + box.width / 2
    return [
      { width: `${start.width}px`, translate: `${middle(start) - middle(end)}px` },
      { width: `${end.width}px`, translate: '0px' },
    ]
  })

  return (
    <nav data-pane data-sections aria-label={label} className={cn('flex flex-wrap gap-0.5', className)}>
      {sections.map(({ id, title }) => {
        const open = current === id
        return (
          <Button key={id} size="sm" variant="ghost" className={cn('px-2', !open && 'text-muted-foreground')} aria-current={open ? 'page' : undefined} onClick={() => onChange(id)}>
            <span className="relative grid h-full items-center justify-items-center">
              {/* Both weights keep their room, so nothing moves on a switch: in some fonts, as Arabic's,
                  the bold name is the narrower one. The one not shown isn't read out. */}
              <span aria-hidden={open} className={cn('col-start-1 row-start-1', open && 'invisible')}>{title}</span>
              <span aria-hidden={!open} className={cn('col-start-1 row-start-1 font-semibold', !open && 'invisible')}>{title}</span>
              <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center">
                <span
                  ref={lineRef(id)}
                  className={cn('h-0.5 w-full shrink-0 rounded-full bg-primary', !open && 'invisible')}
                />
              </span>
            </span>
          </Button>
        )
      })}
    </nav>
  )
}
