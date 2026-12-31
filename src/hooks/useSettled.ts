import { useEffect, useState } from 'react'

// A typed value once typing pauses, for asking qBittorrent about it.
export function useSettled(value: string, wait: number) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), wait)
    return () => clearTimeout(timer)
  }, [value, wait])
  return settled
}
