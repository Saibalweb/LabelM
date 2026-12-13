import { useSyncExternalStore } from 'react'
import {
  autoConnectScale,
  connectScale,
  detectScaleBaud,
  disconnectScale,
  getScaleState,
  pressScalePrint,
  setScaleMockEnabled,
  setScalePaused,
  setScaleSettings,
  subscribeScale,
  toggleScalePause,
  useCurrentScaleReading,
} from '@/lib/scale/store'

export function useWeighingScale() {
  const state = useSyncExternalStore(subscribeScale, getScaleState, getScaleState)

  return {
    ...state,
    autoConnect: autoConnectScale,
    connect: connectScale,
    disconnect: disconnectScale,
    detectBaud: detectScaleBaud,
    pressPrint: pressScalePrint,
    useCurrent: useCurrentScaleReading,
    setPaused: setScalePaused,
    togglePause: toggleScalePause,
    updateSettings: setScaleSettings,
    setMockEnabled: setScaleMockEnabled,
  }
}
