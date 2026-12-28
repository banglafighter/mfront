import { useMemo } from "mfront-runtime"

export type StorageType = "local" | "session"

function serialize(value: unknown) {
    if (typeof value === "string") {
        try {
            JSON.parse(value)
        } catch {
            return value
        }
    }
    return JSON.stringify(value)
}

function encode(value: string) {
    let bytes = ""
    for (const byte of new TextEncoder().encode(value)) {
        bytes += String.fromCharCode(byte)
    }
    return btoa(bytes)
}

function decode(value: string) {
    const bytes = atob(value)
    try {
        return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(Uint8Array.from(bytes, char => char.charCodeAt(0)))
    } catch {
        // SEMS encoded Latin-1 strings directly with btoa.
        return bytes
    }
}

export function browserStorage(type: StorageType = "local") {
    function access<T>(work: (storage: Storage) => T, fallback: T): T {
        try {
            if (typeof window !== "undefined") {
                return work(type === "session" ? window.sessionStorage : window.localStorage)
            }
        } catch {
            return fallback
        }
        return fallback
    }

    return {
        set(key: string, value: unknown, options?: { encodeBase64?: boolean }): boolean {
            return access(storage => {
                const text = serialize(value)
                if (text === undefined) {
                    return false
                }
                storage.setItem(key, options?.encodeBase64 ? encode(text) : text)
                return true
            }, false)
        },
        get<T = unknown>(key: string, options?: { decodeBase64?: boolean }): T | null {
            return access(storage => {
                const raw = storage.getItem(key)
                if (raw === null) {
                    return null
                }
                const text = options?.decodeBase64 ? decode(raw) : raw
                try {
                    return JSON.parse(text) as T
                } catch {
                    return text as T
                }
            }, null)
        },
        remove(key: string): boolean {
            return access(storage => {
                storage.removeItem(key)
                return true
            }, false)
        },
        clear(): boolean {
            return access(storage => {
                storage.clear()
                return true
            }, false)
        },
    }
}

export type BrowserStorageAction = ReturnType<typeof browserStorage>

export function useBrowserStorage(type: StorageType = "local"): BrowserStorageAction {
    return useMemo(() => browserStorage(type), [type])
}
