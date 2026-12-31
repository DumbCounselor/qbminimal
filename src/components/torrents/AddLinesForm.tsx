import { WorkIcon } from '@/components/WorkIcon'
import type { FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { submitOnModEnter } from '@/lib/shortcutKeys'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

// Below a list in the details: a box for one address per line, with its button beside it, laid
// out like the Comment field under Actions. Trackers, web seeds and peers add this way.
export function AddLinesForm({ id, label, placeholder, value, onChange, onSubmit, pending, disabled, button, widthOf, className }: {
  id: string
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  onSubmit: (event: FormEvent) => void
  pending: boolean
  disabled?: boolean
  button: string
  // The label of the same button in another form, which this one is as wide as when that's longer.
  widthOf?: string
  className?: string
}) {
  return (
    <form onSubmit={onSubmit} className={cn('space-y-1', className)}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
      <div className="flex max-w-3xl flex-wrap items-start gap-2">
        <Textarea
          id={id}
          required
          disabled={disabled}
          rows={2}
          wrapperClassName="min-w-0 flex-1 basis-40"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={submitOnModEnter}
          placeholder={placeholder}
          className="min-h-14 px-2 py-1 font-mono text-xs"
          dir="ltr"
        />
        <Button type="submit" size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs [&_svg:not([class*=size-])]:size-3.5" disabled={pending || disabled} title={t('Ctrl or ⌘ and Enter')}>
          {/* The icon goes with its label, so spare width falls on both sides of the two. */}
          <span className="grid justify-items-center">
            <span className="col-start-1 row-start-1 flex items-center gap-1"><WorkIcon busy={pending} icon={Plus} />{button}</span>
            {widthOf && <span aria-hidden className="invisible col-start-1 row-start-1 flex items-center gap-1"><Plus />{widthOf}</span>}
          </span>
        </Button>
      </div>
    </form>
  )
}
