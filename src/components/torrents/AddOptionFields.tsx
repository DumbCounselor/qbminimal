import { ChevronDown, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CheckField } from '@/components/CheckField'
import { selectClass } from '@/components/selectClass'
import { Input } from '@/components/ui/input'
import { useApiFeature, useCategories, usePreferences, useTags } from '@/hooks/useApi'
import { sortNames } from '@/lib/collate'
import { picksFolders, type AddTorrentOptions } from '@/lib/addTorrent'
import { DownloadPathField, Field, SavePathField } from './SavePathField'
import { t } from '@/i18n'

function TriSelect({ id, value, onChange, labels, disabled }: { id: string; value: string; disabled?: boolean; onChange: (value: '' | 'true' | 'false') => void; labels: [string, string, string] }) {
  return (
    <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as '' | 'true' | 'false')} className={selectClass}>
      <option value="">{labels[0]}</option>
      <option value="true">{labels[1]}</option>
      <option value="false">{labels[2]}</option>
    </select>
  )
}

// Everything that can be set for torrents being added, folded away under its button: on the Add page,
// and when adding search results and RSS articles. `id` starts the fields' ids, `count` is how many are added.
export function AddOptionFields({ id, options, onChange, count, open, onOpenChange }: { id: string; options: AddTorrentOptions; onChange: (change: (options: AddTorrentOptions) => AddTorrentOptions) => void; count: number; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data: categories } = useCategories()
  const { data: tags } = useTags()
  const { data: prefs } = usePreferences()
  const managed = picksFolders(options, prefs)
  // qBittorrent before 5.1 ignores it.
  const canForce = useApiFeature('addForced')
  const set = <K extends keyof AddTorrentOptions>(key: K, value: AddTorrentOptions[K]) => onChange(prev => ({ ...prev, [key]: value }))
  return (
    <>
      <Button type="button" variant="ghost" size="sm" className="-ms-1.5 self-start has-[>svg]:ps-1.5" aria-expanded={open} onClick={() => onOpenChange(!open)}>
        {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4 rtl:rotate-180" />}
        {t('More options')}
      </Button>
      {open && (
        <div className="space-y-3 rounded-md border p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('Category')} htmlFor={`${id}-category`}>
              <select id={`${id}-category`} value={options.category} onChange={(e) => set('category', e.target.value)} className={selectClass}>
                <option value="">{t('No category')}</option>
                {sortNames(Object.keys(categories ?? {})).map(name => <option key={name} value={name}>{name}</option>)}
              </select>
            </Field>
            <Field label={t('Tags, separated by commas')} htmlFor={`${id}-tags`}>
              <Input id={`${id}-tags`} list={`${id}-tags-list`} value={options.tags} onChange={(e) => set('tags', e.target.value)} className="h-9" />
              <datalist id={`${id}-tags-list`}>{(tags ?? []).map(tag => <option key={tag} value={tag} />)}</datalist>
            </Field>
          </div>

          <SavePathField id={`${id}-save-path`} value={options.savePath} onChange={(value) => set('savePath', value)} category={options.category} autoTMM={options.autoTMM} />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={t('When added')} htmlFor={`${id}-start`}>
              <TriSelect id={`${id}-start`} value={options.start} onChange={(value) => set('start', value)} labels={[t('qBittorrent\'s default'), t('Start'), t('Don\'t start')]} />
            </Field>
            <Field label={t('Stop when')} htmlFor={`${id}-stop-condition`}>
              <select id={`${id}-stop-condition`} value={options.stopCondition} disabled={options.start === 'false'} onChange={(e) => set('stopCondition', e.target.value as AddTorrentOptions['stopCondition'])} className={selectClass}>
                <option value="">{t('qBittorrent\'s default')}</option>
                <option value="None">{t('Never')}</option>
                <option value="MetadataReceived">{t('Metadata is received')}</option>
                <option value="FilesChecked">{t('Files are checked')}</option>
              </select>
            </Field>
            <Field label={t('Content layout')} htmlFor={`${id}-layout`}>
              <select id={`${id}-layout`} value={options.contentLayout} onChange={(e) => set('contentLayout', e.target.value as AddTorrentOptions['contentLayout'])} className={selectClass}>
                <option value="">{t('qBittorrent\'s default')}</option>
                <option value="Original">{t('Original')}</option>
                <option value="Subfolder">{t('Create subfolder')}</option>
                <option value="NoSubfolder">{t('Don\'t create subfolder')}</option>
              </select>
            </Field>
            <Field label={t('Automatic management')} htmlFor={`${id}-auto-tmm`}>
              <TriSelect id={`${id}-auto-tmm`} value={options.autoTMM} onChange={(value) => set('autoTMM', value)} labels={[t('qBittorrent\'s default'), t('On'), t('Off')]} />
            </Field>
            <Field label={t('Add to top of queue')} htmlFor={`${id}-queue-top`}>
              <TriSelect id={`${id}-queue-top`} value={options.addToTopOfQueue} onChange={(value) => set('addToTopOfQueue', value)} labels={[t('qBittorrent\'s default'), t('Yes'), t('No')]} />
            </Field>
            <Field label={t('Separate folder for incomplete files')} htmlFor={`${id}-use-download-path`}>
              <TriSelect id={`${id}-use-download-path`} value={managed ? '' : options.useDownloadPath} disabled={managed} onChange={(value) => set('useDownloadPath', value)} labels={[t('qBittorrent\'s default'), t('Yes'), t('No')]} />
            </Field>
          </div>

          {options.useDownloadPath === 'true' && !managed && (
            <DownloadPathField id={`${id}-download-path`} value={options.downloadPath} onChange={(value) => set('downloadPath', value)} category={options.category} autoTMM={options.autoTMM} />
          )}

          {/* A name already typed stays in sight with more torrents, so it can be taken out. */}
          {(count <= 1 || options.rename.trim() !== '') && (
            <Field label={t('Rename torrent (blank = keep its name)')} htmlFor={`${id}-rename`}>
              <Input id={`${id}-rename`} value={options.rename} onChange={(e) => set('rename', e.target.value)} className="h-9" />
            </Field>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label={t('Download limit (KiB/s)')} htmlFor={`${id}-dl-limit`}>
              <Input id={`${id}-dl-limit`} type="number" min={0} placeholder={t('No limit')} value={options.dlLimitKiB} onChange={(e) => set('dlLimitKiB', e.target.value)} className="h-9" />
            </Field>
            <Field label={t('Upload limit (KiB/s)')} htmlFor={`${id}-up-limit`}>
              <Input id={`${id}-up-limit`} type="number" min={0} placeholder={t('No limit')} value={options.upLimitKiB} onChange={(e) => set('upLimitKiB', e.target.value)} className="h-9" />
            </Field>
          </div>

          <Field label={t('Seeding limits')} htmlFor={`${id}-share-mode`}>
            <select id={`${id}-share-mode`} value={options.shareLimits.mode} onChange={(e) => set('shareLimits', { ...options.shareLimits, mode: e.target.value as AddTorrentOptions['shareLimits']['mode'] })} className={selectClass}>
              <option value="global">{t('qBittorrent\'s default')}</option>
              <option value="none">{t('No limit')}</option>
              <option value="custom">{t('Custom limits')}</option>
            </select>
          </Field>
          {options.shareLimits.mode === 'custom' && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Field label={t('Ratio')} htmlFor={`${id}-ratio`}>
                <Input id={`${id}-ratio`} type="number" min={0} step="any" placeholder={t('No limit')} value={options.shareLimits.ratio} onChange={(e) => set('shareLimits', { ...options.shareLimits, ratio: e.target.value })} className="h-9" />
              </Field>
              <Field label={t('Seeding time (minutes)')} htmlFor={`${id}-seeding-time`}>
                <Input id={`${id}-seeding-time`} type="number" min={0} step={1} placeholder={t('No limit')} value={options.shareLimits.seedingMinutes} onChange={(e) => set('shareLimits', { ...options.shareLimits, seedingMinutes: e.target.value })} className="h-9" />
              </Field>
              <Field label={t('Inactive time (minutes)')} htmlFor={`${id}-inactive-time`}>
                <Input id={`${id}-inactive-time`} type="number" min={0} step={1} placeholder={t('No limit')} value={options.shareLimits.inactiveMinutes} onChange={(e) => set('shareLimits', { ...options.shareLimits, inactiveMinutes: e.target.value })} className="h-9" />
              </Field>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <CheckField id={`${id}-skip-check`} label={t('Skip hash check')} checked={options.skipChecking} onChange={(value) => set('skipChecking', value)} />
            <CheckField id={`${id}-sequential`} label={t('Sequential download')} checked={options.sequentialDownload} onChange={(value) => set('sequentialDownload', value)} />
            <CheckField id={`${id}-first-last`} label={t('First and last pieces first')} checked={options.firstLastPiecePrio} onChange={(value) => set('firstLastPiecePrio', value)} />
            <CheckField id={`${id}-forced`} label={t('Force start')} checked={canForce && options.forced} disabled={!canForce} onChange={(value) => set('forced', value)} />
          </div>
        </div>
      )}
    </>
  )
}
