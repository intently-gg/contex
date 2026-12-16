/**
 * Helpers for zustand persist blobs in localStorage.
 * Two windows share one localStorage, and each persist write replaces the whole key.
 * Mutations take a short lock and merge the latest blob so one window cannot drop the other's ABI.
 */

export function reviveJson(_key: string, value: unknown): unknown {
  if (typeof value === "string" && /^\d+n$/.test(value)) {
    return BigInt(value.slice(0, -1))
  }
  return value
}

export function readPersistedSlice<T>(name: string): T | null {
  if (typeof localStorage === "undefined") return null
  try {
    const str = localStorage.getItem(name)
    if (!str) return null
    const parsed = JSON.parse(str, reviveJson) as { state?: T }
    return parsed?.state ?? null
  } catch (error) {
    console.error(`Failed to read ${name} from localStorage`, error)
    return null
  }
}

export function listenForStorageKey(name: string, onChange: (newValue: string | null) => void): void {
  if (typeof window === "undefined") return
  window.addEventListener("storage", (event) => {
    if (event.key === name) onChange(event.newValue)
  })
}

/**
 * localStorage writes are atomic, but read-modify-write is not.
 * Hold a sibling lock key across the merge so two windows adding the same ABI
 * cannot each persist a snapshot that omits the other's record.
 */
export function withStorageLock<T>(lockKey: string, fn: () => T): T {
  if (typeof localStorage === "undefined") return fn()

  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  const started = Date.now()

  while (Date.now() - started < 1500) {
    const current = localStorage.getItem(lockKey)
    const lockedAt = current ? Number(current.slice(current.lastIndexOf(":") + 1)) : 0
    const heldByOther = !!current && Date.now() - lockedAt < 1000
    if (!heldByOther) {
      localStorage.setItem(lockKey, `${token}:${Date.now()}`)
      if (localStorage.getItem(lockKey)?.startsWith(`${token}:`)) {
        try {
          return fn()
        } finally {
          if (localStorage.getItem(lockKey)?.startsWith(`${token}:`)) {
            localStorage.removeItem(lockKey)
          }
        }
      }
    }
  }

  return fn()
}
