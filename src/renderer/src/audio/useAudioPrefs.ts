import { useCallback, useMemo, useState } from 'react'
import { loadEq, loadNormalise, saveEq, saveNormalise, type EqState } from './eq'

export interface AudioPrefs {
  eq: EqState
  normalise: boolean
  setEq(next: EqState): void
  setNormalise(on: boolean): void
}

export function useAudioPrefs(): AudioPrefs {
  const [eq, updateEq] = useState(() => loadEq(localStorage))
  const [normalise, updateNormalise] = useState(() => loadNormalise(localStorage))

  const setEq = useCallback((next: EqState): void => {
    updateEq(next)
    saveEq(localStorage, next)
  }, [])

  const setNormalise = useCallback((on: boolean): void => {
    updateNormalise(on)
    saveNormalise(localStorage, on)
  }, [])

  return useMemo(() => ({ eq, normalise, setEq, setNormalise }), [eq, normalise, setEq, setNormalise])
}
