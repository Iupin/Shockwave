export interface Clock {
  get(): number
  set(seconds: number): void
  subscribe(listener: () => void): () => void
}

export function createClock(): Clock {
  const listeners = new Set<() => void>()
  let time = 0
  return {
    get: () => time,
    set: (seconds) => {
      if (seconds === time) return
      time = seconds
      listeners.forEach((listener) => listener())
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  }
}
