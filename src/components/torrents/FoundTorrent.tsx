import type { MouseEvent, ReactNode } from 'react'
import { CircleCheck, Copy, Download, ExternalLink } from 'lucide-react'
import { copyAndSay } from '@/components/CopyButton'
import { RowMenu } from '@/components/RowMenu'
import { Button } from '@/components/ui/button'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

// What search results and RSS articles share: both are torrents found elsewhere, to add from their row.

// Marks one that's already among the torrents, so it isn't added twice.
export function AddedMark() {
  return (
    <Tooltip label={t('Already added')}>
      <span role="img" aria-label={t('Already added')} className="me-1.5 inline-flex align-text-bottom text-green-600 dark:text-green-500"><CircleCheck className="size-4" /></span>
    </Tooltip>
  )
}

// Its buttons: add it, open its page, and a menu to copy its name and links.
export function FoundTorrentLinks({ name, link, page, small = false, onAdd, onOpened, children }: {
  name: string
  // Its torrent or magnet link, and its web page.
  link?: string
  page?: string
  // For table rows, which are lower.
  small?: boolean
  onAdd: () => void
  onOpened?: () => void
  // More menu items.
  children?: ReactNode
}) {
  const size = cn('shrink-0', small ? 'size-7' : 'size-8')
  return (
    <span className={cn('flex shrink-0 items-center', small ? 'gap-0.5' : 'gap-1')}>
      {link && (
        <Button variant="ghost" size="icon" tone="blue" className={size} aria-label={t('Add {fileName}', { fileName: name })} title={t('Add')} onClick={(e) => { e.stopPropagation(); onAdd() }}>
          <Download className="size-4" />
        </Button>
      )}
      {page && (
        <Button variant="ghost" size="icon" className={size} asChild>
          <a
            href={page} target="_blank" rel="noopener noreferrer" aria-label={t('Open its page')} title={t('Open its page')}
            onClick={(e) => { e.stopPropagation(); onOpened?.() }}
            // A middle click opens it in a new tab without a click event, and counts as opened too.
            onAuxClick={(e: MouseEvent) => { if (e.button === 1) onOpened?.() }}
          ><ExternalLink className="size-4" /></a>
        </Button>
      )}
      <RowMenu label={name} className={size}>
        <DropdownMenuItem onClick={() => void copyAndSay(name, t('Name'))}><Copy />{t('Copy name')}</DropdownMenuItem>
        {link && <DropdownMenuItem onClick={() => void copyAndSay(link, t('Download link'))}><Copy />{t('Copy download link')}</DropdownMenuItem>}
        {page && <DropdownMenuItem onClick={() => void copyAndSay(page, t('Page address'))}><Copy />{t('Copy page address')}</DropdownMenuItem>}
        {children}
      </RowMenu>
    </span>
  )
}
