// Small choices remembered on this device. A private window or blocked storage just forgets them.
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

// Told of every choice that changes: lib/sharedSettings, and what shows one it may change.
const listeners = new Set<(key: string) => void>()
export function onStored(changed: (key: string) => void) {
  listeners.add(changed)
  return () => { listeners.delete(changed) }
}

export function writeStored(key: string, value: string | null) {
  try {
    if (localStorage.getItem(key) === value) return
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Not remembered, which only costs the choice next time.
    return
  }
  listeners.forEach(changed => changed(key))
}

// Where this tab was, so a reload stays there. A new tab or window starts fresh. Only one of `known` is
// taken, as a newer or older version may have had others.
export function readPlace<T extends string>(key: string, known: readonly T[], fallback: T): T {
  try {
    const place = sessionStorage.getItem(key) as T
    return known.includes(place) ? place : fallback
  } catch {
    return fallback
  }
}

export function writePlace(key: string, place: string) {
  try {
    sessionStorage.setItem(key, place)
  } catch {
    // Not kept, which only costs the place after a reload.
  }
}
