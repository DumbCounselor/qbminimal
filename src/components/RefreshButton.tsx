import { useState, type ComponentProps } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

// A button whose arrows turn once when it's clicked, and on for as long as `busy` says there is
// work. They always finish the turn, so a quick answer shows too and they never jump back.
export function RefreshButton({ busy = false, onClick, children, ...props }: ComponentProps<typeof Button> & { busy?: boolean }) {
  const [turning, setTurning] = useState(false)
  if (busy && !turning) setTurning(true)
  return (
    <Button type="button" variant="outline" {...props} onClick={(e) => { setTurning(true); onClick?.(e) }}>
      <RefreshCw className={turning ? 'motion-safe:animate-spin' : undefined} onAnimationIteration={() => { if (!busy) setTurning(false) }} />
      {children}
    </Button>
  )
}
