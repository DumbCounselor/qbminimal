import { useState } from 'react'
import { FolderOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FolderPicker } from '@/components/settings/FolderPicker'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

// Beside a field for a folder (or a file) where qBittorrent runs: opens the folders there to pick from.
// `start` is where it opens while the field is empty.
export function BrowseButton({ label, value, start, mode = 'dirs', onPick, disabled, className }: {
  label: string
  value: string
  start?: string
  mode?: 'dirs' | 'all'
  onPick: (path: string) => void
  disabled?: boolean
  className?: string
}) {
  const [picking, setPicking] = useState(false)
  return (
    <>
      <Button type="button" size="icon" variant="outline" className={cn('size-9 shrink-0', className)} aria-label={t('Browse for {label}', { label })} title={t('Browse')} disabled={disabled} onClick={() => setPicking(true)}>
        <FolderOpen className="size-4" />
      </Button>
      {picking && <FolderPicker open onOpenChange={setPicking} mode={mode} start={value.trim() || start || '/'} onPick={onPick} />}
    </>
  )
}
