import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// Node 25+ also defines Web Storage; use isolated browser-like storage in jsdom.
function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key) },
    setItem: (key, value) => { values.set(key, String(value)) }
  }
}
for (const name of ['localStorage', 'sessionStorage'] as const) {
  const value = memoryStorage()
  Object.defineProperty(window, name, { value, configurable: true })
  Object.defineProperty(globalThis, name, { value, configurable: true })
}
afterEach(() => { cleanup(); window.localStorage.clear(); window.sessionStorage.clear() })
