import {useState} from 'react'

/**
 * State kept in localStorage under `key` as JSON, read once on mount. `validate` turns whatever was saved (or
 * undefined, when nothing was) into a usable value, so a value saved in an older shape, or edited by hand, can't
 * break the page. Storage that can't be read or written (private mode, a full quota) just leaves it in memory.
 */
export function useLocalStorageState<T>(key: string, validate: (saved: unknown) => T): [T, (value: T) => void] {
    const [value, setValue] = useState<T>(() => {
        try {
            const saved = localStorage.getItem(key)
            return validate(saved === null ? undefined : JSON.parse(saved))
        } catch {
            return validate(undefined)
        }
    })

    const save = (next: T) => {
        setValue(next)
        try {
            localStorage.setItem(key, JSON.stringify(next))
        } catch {
            // kept for this visit only
        }
    }

    return [value, save]
}
