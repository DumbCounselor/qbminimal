import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useAppVersion, useWebApiVersion } from './useApi'
import { reportFailure } from './use-toast'
import { hasStatus, qbitClient } from '@/lib/api'
import { supportsFeature } from '@/lib/apiVersion'
import { defaultPriorities, readMetadata, type TorrentMetadata } from '@/lib/addTorrent'
import { saveFile } from '@/lib/fileDownloads'
import { isMagnet } from '@/lib/searchFilters'
import { metadataLink } from '@/lib/trackers'
import { t } from '@/i18n'

const POLL_MS = 1500
const TIMEOUT_MS = 60000
const REREAD_TIMEOUT_MS = 20000

// qBittorrent's answer to a file choice for a torrent whose file list it doesn't hold.
export const isForgottenFileList = (error: unknown) => error instanceof Error && error.message.includes('filePriorities')

// Why qBittorrent didn't add a torrent, where its answer alone wouldn't say. 409 means it added none, mostly because it already has them.
export const refusedReason = (error: unknown): string | undefined =>
  isForgottenFileList(error) ? t('qBittorrent no longer has this torrent\'s file list. It may already be in your list; otherwise choose its files again, or add it without choosing.')
    : hasStatus(error, 409) ? t('qBittorrent rejected it. It may already be in your list, or the link may be invalid.')
      : error instanceof Error && error.message ? error.message : undefined

// What was read before, to start with.
export interface KeptFileList {
  metadata: TorrentMetadata | null
  metadataSource: string | null
  priorities: number[]
}

interface FileListOptions {
  // The one link or .torrent file whose files can be chosen, and a key that tells it from others. Null for none.
  source: string | File | null
  sourceKey: string | null
  // The search plugin that downloads the link's .torrent.
  downloader?: string
  kept?: KeptFileList
  // How long the source has to stay the same before it's looked up. With 0, in the dialog for one torrent,
  // closing it also stops the lookup; the Add page goes on with it when it's opened again.
  delay: number
}

export type FileList = ReturnType<typeof useFileList>

// The files of a torrent that isn't added yet, looked up on their own, and which of them to download.
export function useFileList({ source, sourceKey, downloader, kept, delay }: FileListOptions) {
  const { data: webApiVersion } = useWebApiVersion()
  const { data: qbittorrentVersion } = useAppVersion()
  const supported = supportsFeature(webApiVersion, 'metadata')
  const canCancel = supportsFeature(webApiVersion, 'cancelMetadata')
  const looksUp = supported && sourceKey !== null
  const [metadata, setMetadata] = useState(kept?.metadata ?? null)
  const [metadataSource, setMetadataSource] = useState(kept?.metadataSource ?? null)
  const [priorities, setPriorities] = useState(kept?.priorities ?? [])
  // Without a wait it's looked up at once, so it starts that way rather than flashing the button.
  const [fetching, setFetching] = useState(looksUp && !delay)
  const [error, setError] = useState<string | null>(null)
  const run = useRef(0)
  // The file choice belongs to the source it was read from.
  const active = metadata && sourceKey !== null && metadataSource === sourceKey ? metadata : null

  // Stops a running request when the page closes.
  const stopLookup = useRef<(() => void) | null>(null)
  useEffect(() => () => { run.current++; stopLookup.current?.() }, [])

  const ask = (link: string) => qbitClient.fetchMetadata(metadataLink(link, qbittorrentVersion), downloader)

  // qBittorrent keeps looking for a magnet link's file list on its own until it's told to stop.
  const cancelLookup = () => {
    if (typeof source === 'string' && canCancel) void qbitClient.cancelFetchMetadata(source).catch(() => undefined)
  }
  const stop = () => {
    run.current++
    setFetching(false)
    setError(t('Stopped'))
    cancelLookup()
  }
  const clear = () => {
    run.current++
    setMetadata(null)
    setMetadataSource(null)
    setPriorities([])
  }

  const fetch = async () => {
    if (!source) return
    const mine = ++run.current
    setFetching(true)
    setMetadata(null)
    setError(null)
    const show = (found: TorrentMetadata, hash: string | undefined) => {
      setMetadata(hash ? { ...found, hash } : found)
      setMetadataSource(sourceKey)
      setPriorities(defaultPriorities(found.files))
    }
    if (!delay) stopLookup.current = cancelLookup
    const started = Date.now()
    try {
      if (source instanceof File) {
        // qBittorrent reads the file and keeps it, so it can be added by hash with the chosen files.
        const [parsed] = await qbitClient.parseMetadata([source])
        const found = readMetadata(parsed)
        const hash = (parsed as { hash?: string } | undefined)?.hash
        if (run.current !== mine) return
        if (!found || !hash) throw new Error(t('qBittorrent didn\'t return the file list'))
        show(found, hash)
        return
      }
      while (run.current === mine) {
        const body = await ask(source)
        const found = readMetadata(body)
        if (run.current !== mine) return
        if (found) {
          show(found, (body as { hash?: string }).hash)
          return
        }
        if (Date.now() - started > TIMEOUT_MS) {
          cancelLookup()
          setError(isMagnet(source) ? t('Couldn\'t get the file list in time. A magnet link needs peers to share it. You can still add the torrent without choosing files.') : t('Couldn\'t get the file list'))
          return
        }
        await new Promise(resolve => setTimeout(resolve, POLL_MS))
      }
    } catch (error) {
      if (run.current !== mine) return
      const message = error instanceof Error ? error.message : ''
      setError(hasStatus(error, 404) ? t('This needs qBittorrent 5.2 or newer.') : message || (source instanceof File ? t('Couldn\'t read the .torrent file') : t('Couldn\'t get the file list')))
    } finally {
      if (run.current === mine) {
        setFetching(false)
        stopLookup.current = null
      }
    }
  }

  // Looks up the file list on its own once the single source stops changing.
  // An Effect Event, so the timer below always runs the latest fetch without restarting.
  // A file list kept from before another page was opened isn't looked up again.
  const fetchLatest = useEffectEvent(() => { if (!active) void fetch() })
  // A new source clears the last lookup's state while rendering, before the effect starts the next.
  const lookupKey = `${supported}|${sourceKey}`
  const [lookupFor, setLookupFor] = useState(lookupKey)
  if (lookupFor !== lookupKey) {
    setLookupFor(lookupKey)
    setFetching(looksUp && !delay)
    setError(null)
  }
  useEffect(() => {
    run.current++
    if (!supported || !sourceKey) return
    const timer = setTimeout(fetchLatest, delay)
    return () => clearTimeout(timer)
  }, [sourceKey, supported, delay])

  // Has qBittorrent read the source's file list again, so a file choice can go with it.
  const reread = async (fileCount: number) => {
    const matches = (body: unknown) => readMetadata(body)?.files.length === fileCount
    try {
      if (source instanceof File) return matches((await qbitClient.parseMetadata([source]))[0])
      const started = Date.now()
      while (source && Date.now() - started < REREAD_TIMEOUT_MS) {
        if (matches(await ask(source))) return true
        await new Promise(resolve => setTimeout(resolve, POLL_MS))
      }
    } catch {
      // Treated as not read; the add's own error is shown.
    }
    return false
  }

  // What qBittorrent does anyway isn't sent.
  const usual = active && defaultPriorities(active.files)
  const chosen = usual && priorities.some((priority, i) => priority !== usual[i]) ? priorities : undefined

  // Adds the torrent with the chosen files. qBittorrent takes a file choice only while it still holds
  // the file list it read, which it forgets once that link is added (even when that fails) and on a
  // new sign-in. Then it's read again, for one more try.
  const send = async (add: (chosen: number[] | undefined) => Promise<unknown>): Promise<unknown> => {
    try {
      return await add(chosen).catch(async (error: unknown) => {
        if (!chosen || !isForgottenFileList(error) || !(await reread(chosen.length))) throw error
        return add(chosen)
      })
    } catch (error) {
      // Still refused after reading the list again: qBittorrent keeps none for a torrent it already has.
      if (isForgottenFileList(error)) setMetadata(null)
      throw error
    }
  }

  const saveTorrentFile = async () => {
    if (typeof source !== 'string' || !active) return
    try {
      saveFile(await qbitClient.saveMetadata(metadataLink(source, qbittorrentVersion)), `${active.name.replace(/[\\/:*?"<>|]/g, '_') || active.hash || 'torrent'}.torrent`)
    } catch (error) {
      reportFailure(t('Couldn\'t save the .torrent file'), error)
    }
  }

  return {
    source, supported, active, priorities, setPriorities, fetching, error, chosen,
    // Every file is left out, so there's nothing to download.
    nothingChosen: !!active && priorities.every(priority => priority === 0),
    // To start with them again another time.
    kept: { metadata, metadataSource, priorities } satisfies KeptFileList,
    fetch, stop, clear, send, saveTorrentFile,
  }
}
