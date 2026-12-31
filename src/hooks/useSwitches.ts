import { useCallback, useRef, useState } from 'react'

// Switches and boxes in a list that qBittorrent saves: each shows its new state at once, and the old one
// again if it's refused. The changes go out one after the other, so quick ones aren't lost and the last
// one stays. `turn` is done once the list has the change.
export function useSwitches() {
  const [waiting, setWaiting] = useState<ReadonlyMap<string, { on: boolean }>>(new Map())
  const last = useRef<Promise<unknown>>(Promise.resolve())
  const turn = useCallback((name: string, on: boolean, send: () => Promise<unknown>) => {
    const change = { on }
    setWaiting(now => new Map(now).set(name, change))
    last.current = last.current.then(send).catch(() => undefined).then(() => setWaiting(now => {
      if (now.get(name) !== change) return now
      const left = new Map(now)
      left.delete(name)
      return left
    }))
  }, [])
  return { isOn: (name: string, saved: boolean) => waiting.get(name)?.on ?? saved, turn }
}
