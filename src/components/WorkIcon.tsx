import { useEffect, useState } from 'react'
import { Loader2, type LucideIcon } from 'lucide-react'

// Quicker answers than this show no spinner, which would only flash.
const PATIENCE = 150

// A button's icon that turns into a spinner of the same size while qBittorrent is answering.
export function WorkIcon({ busy, icon: Icon }: { busy: boolean; icon: LucideIcon }) {
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => setWaiting(true), PATIENCE)
    return () => { clearTimeout(timer); setWaiting(false) }
  }, [busy])
  return busy && waiting ? <Loader2 className="animate-spin" /> : <Icon />
}
