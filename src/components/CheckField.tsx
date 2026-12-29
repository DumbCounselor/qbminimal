import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'

// A tick box with its label beside it, as the forms have them.
export function CheckField({ id, label, checked, disabled, onChange }: { id: string; label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return (
    // Relative keeps the tick box's hidden input in here: it would stretch a dialog whose fields scroll.
    <div className="relative flex items-center gap-2">
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(value) => onChange(!!value)} />
      <Label htmlFor={id} className="text-sm font-normal">{label}</Label>
    </div>
  )
}
