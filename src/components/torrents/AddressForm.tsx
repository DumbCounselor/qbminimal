import type { FormEvent, ReactNode } from 'react'
import { Check } from 'lucide-react'
import { WorkIcon } from '@/components/WorkIcon'
import { Button } from '@/components/ui/button'
import { t } from '@/i18n'

// Changes the address of a tracker or web seed in its row. `children` is its field.
export function AddressForm({ onSubmit, onCancel, pending, children }: { onSubmit: (e: FormEvent) => void; onCancel: () => void; pending: boolean; children: ReactNode }) {
  return (
    <form onSubmit={onSubmit} className="space-y-2">
      {children}
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="outline" className="h-8 text-xs" disabled={pending}><WorkIcon busy={pending} icon={Check} />{t('Save')}</Button>
        <Button type="button" size="sm" variant="ghost" className="h-8 rounded-full text-xs" onClick={onCancel}>{t('Cancel')}</Button>
      </div>
    </form>
  )
}
