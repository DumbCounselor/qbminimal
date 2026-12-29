import { foldCase } from '@/lib/collate'
import type { SearchResult, Torrent } from '@/types'
import { magnetHash } from './addTorrent'

const nameKey = (name: string) => foldCase(name.trim())

// Whether a search result or an RSS article is a torrent already in the list: by the hash in its magnet link, or
// else, for a link to a .torrent file, by the same name.
export function addedMatcher(torrents: Torrent[]): (found: Pick<SearchResult, 'fileUrl' | 'fileName'>) => boolean {
  const hashes = new Set(torrents.flatMap(torrent => [torrent.hash, torrent.infohash_v1].filter((hash): hash is string => !!hash)))
  const names = new Set(torrents.map(torrent => nameKey(torrent.name)))
  return found => {
    const hash = magnetHash(found.fileUrl)
    return hash ? hashes.has(hash) : names.has(nameKey(found.fileName))
  }
}
