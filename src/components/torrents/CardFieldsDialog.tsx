import { Button } from '@/components/ui/button'
import { CheckField } from '@/components/CheckField'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CARD_EXTRAS, CARD_FACTS, DEFAULT_CARD_FIELDS, isDefaultCard, toggleCardField, type CardField } from '@/lib/cardFields'
import { getColumn } from '@/lib/torrentColumns'
import { t } from '@/i18n'

const labelOf = (field: CardField) => (field === 'eta' ? `${getColumn('eta').label}/${getColumn('ratio').label}` : field === 'num_seeds' ? `${getColumn('num_seeds').label}/${getColumn('num_leechs').label}` : getColumn(field).label)

// Which facts the cards show. The cards behind it follow each tick.
export function CardFieldsDialog({ open, onOpenChange, fields, onChange }: { open: boolean; onOpenChange: (open: boolean) => void; fields: readonly CardField[]; onChange: (fields: readonly CardField[]) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('Card fields')}</DialogTitle>
          <DialogDescription>{t('Extra details on each card.')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-x-6 sm:grid-cols-2">
          {[...CARD_FACTS, ...CARD_EXTRAS].map(field => (
            // The whole row, with no gap to the next, so quick clicks down the list all count.
            <CheckField key={field} id={`card-field-${field}`} className="min-h-8 w-full" label={labelOf(field)} checked={fields.includes(field)} onChange={() => onChange(toggleCardField(fields, field))} />
          ))}
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" className="rounded-full" disabled={isDefaultCard(fields)} onClick={() => onChange(DEFAULT_CARD_FIELDS)}>{t('Reset')}</Button>
          <Button type="button" onClick={() => onOpenChange(false)}>{t('Done')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
