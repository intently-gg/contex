import { create } from "zustand"
import { persist } from "zustand/middleware"
import { bigintReplacer } from "@/lib/utils"
import { listenForStorageKey, readPersistedSlice, reviveJson, withStorageLock } from "@/lib/persistedState"

let lastWrittenAbiStorage = ""

const ABI_STORAGE_KEY = "abi-storage"
const ABI_LOCK_KEY = "abi-storage:lock"

export interface ABIEntry {
  label: string
  abi: unknown
}

interface ABIStore {
  abis: Record<string, ABIEntry> // key is GUID, value is { label, abi }
  setABIs: (abis: Record<string, ABIEntry>) => void
  addABI: (label: string, content: unknown) => string | null // returns GUID, or null if the label is taken
  deleteABI: (abiKey: string) => void
  setABILabel: (abiKey: string, label: string) => boolean
  getABIKeyByLabel: (label: string) => string | undefined
  isLabelUnique: (label: string, excludeKey?: string) => boolean
  generateGUID: () => string
}

function readMergedAbis(memory: Record<string, ABIEntry>): Record<string, ABIEntry> {
  // Disk is the cross-window source of truth. Merging memory back in would
  // resurrect an ABI another window just deleted.
  if (typeof localStorage === "undefined" || !localStorage.getItem(ABI_STORAGE_KEY)) {
    return { ...memory }
  }
  const disk = readPersistedSlice<{ abis?: Record<string, ABIEntry> }>(ABI_STORAGE_KEY)
  if (!disk) return { ...memory }
  return { ...(disk.abis ?? {}) }
}

function labelTaken(abis: Record<string, ABIEntry>, label: string, excludeKey?: string): boolean {
  return Object.entries(abis).some(([key, entry]) => entry?.label === label && key !== excludeKey)
}

function generateUUID(): string {
  // Try crypto.randomUUID() first (modern browsers and Node 14.17+)
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  
  // Fallback: Generate UUID v4 manually
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export const useABIStore = create<ABIStore>()(
  persist(
    (set, get) => ({
      abis: {},

      setABIs: (abis) => set({ abis }),

      generateGUID: () => generateUUID(),

      addABI: (label, content) =>
        withStorageLock(ABI_LOCK_KEY, () => {
          const merged = readMergedAbis(get().abis)
          if (labelTaken(merged, label)) return null
          const guid = generateUUID()
          set({
            abis: {
              ...merged,
              [guid]: {
                label,
                abi: content,
              },
            },
          })
          return guid
        }),

      deleteABI: (abiKey) =>
        withStorageLock(ABI_LOCK_KEY, () => {
          const next = readMergedAbis(get().abis)
          delete next[abiKey]
          set({ abis: next })
        }),

      setABILabel: (abiKey, label) =>
        withStorageLock(ABI_LOCK_KEY, () => {
          const next = readMergedAbis(get().abis)
          if (!next[abiKey]) return false
          if (labelTaken(next, label, abiKey)) return false
          next[abiKey] = {
            ...next[abiKey],
            label,
          }
          set({ abis: next })
          return true
        }),

      getABIKeyByLabel: (label) => {
        const merged = readMergedAbis(get().abis)
        for (const [key, entry] of Object.entries(merged)) {
          if (entry.label === label) {
            return key
          }
        }
        return undefined
      },

      isLabelUnique: (label, excludeKey) => {
        return !labelTaken(readMergedAbis(get().abis), label, excludeKey)
      },
    }),
    {
      name: ABI_STORAGE_KEY,
      partialize: (state) => ({
        abis: state.abis,
      }),
      storage: {
        getItem: (name) => {
          const str = localStorage.getItem(name)
          if (!str) return null
          return JSON.parse(str, reviveJson)
        },
        setItem: (name, value) => {
          const serialized = JSON.stringify(value, bigintReplacer)
          lastWrittenAbiStorage = serialized
          localStorage.setItem(name, serialized)
        },
        removeItem: (name) => {
          localStorage.removeItem(name)
        },
      },
    }
  )
)

listenForStorageKey(ABI_STORAGE_KEY, (newValue) => {
  if (newValue === lastWrittenAbiStorage) return
  void useABIStore.persist.rehydrate()
})

