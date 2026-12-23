import { useState, useSyncExternalStore } from 'react'
import { ChevronDown, ChevronUp, Printer, Scale as ScaleIcon, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useWeighingScale } from '@/hooks/useWeighingScale'
import { scaleSimulator } from '@/lib/scale/mockTransport'
import { BAUD_RATES, type ScaleMode, type ScaleProfile } from '@/lib/scale/types'
import { cn } from '@/lib/utils'

const MODES: { value: ScaleMode; label: string }[] = [
  { value: 'continuous', label: 'Continuous' },
  { value: 'on-stable', label: 'On stable' },
  { value: 'print', label: 'Print' },
]

const PROFILE_OPTIONS: { value: Exclude<ScaleProfile, 'auto'>; label: string }[] = [
  { value: 'essae', label: 'Essae / GEC' },
  { value: 'numeric', label: 'Numeric' },
  { value: 'aandd', label: 'A&D' },
]

const selectClass =
  'h-8 w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-2 font-sans text-[12px] text-on-surface outline-none focus:border-primary'

export function ScaleSimulatorPanel() {
  const scale = useWeighingScale()
  const sim = useSyncExternalStore(
    scaleSimulator.subscribe,
    scaleSimulator.getState,
    scaleSimulator.getState
  )
  const [collapsed, setCollapsed] = useState(false)
  const [weightInput, setWeightInput] = useState('18.1')

  if (!scale.mockEnabled) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => scale.setMockEnabled(true)}
        className="fixed right-4 bottom-4 z-50 h-9 gap-2 rounded-full border-outline-variant bg-surface-container-lowest shadow-lg"
        title="Enable the development-only weighing scale simulator"
      >
        <ScaleIcon className="size-4" />
        Scale simulator
      </Button>
    )
  }

  const connected = scale.status === 'connected'
  const mismatch = sim.baudRate !== scale.settings.baudRate
  const liveText = sim.overload
    ? 'OL'
    : `${sim.live.toFixed(2)} g · ${sim.overload ? 'overload' : sim.stable ? 'stable' : 'weighing…'}`

  return (
    <div className="fixed right-4 bottom-4 z-50 w-[340px] rounded-xl border border-outline-variant bg-surface-container-lowest shadow-xl">
      <div className="flex items-center justify-between gap-2 border-b border-outline-variant px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'size-2 shrink-0 rounded-full',
              !connected ? 'bg-outline' : sim.overload ? 'bg-destructive' : sim.stable ? 'bg-emerald-500' : 'bg-amber-500'
            )}
          />
          <p className="truncate font-label-md text-label-md font-semibold text-on-surface">
            Scale simulator
            <span className="ml-1 font-label-sm font-normal text-on-surface-variant">(dev)</span>
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? 'Expand simulator' : 'Collapse simulator'}
          className="h-7 w-7"
        >
          {collapsed ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </Button>
      </div>

      {collapsed ? null : (
        <div className="space-y-3 p-3">
          <div className="rounded-lg border border-outline-variant/70 bg-surface-container-low px-3 py-2 font-mono font-label-md text-label-md text-on-surface">
            {liveText}
          </div>

          <div className="grid grid-cols-3 gap-1">
            {MODES.map((mode) => (
              <Button
                key={mode.value}
                type="button"
                variant={sim.mode === mode.value ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => scaleSimulator.setMode(mode.value)}
                className="h-7 px-1 text-[11px]"
              >
                {mode.label}
              </Button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1">
              <span className="font-label-sm text-[10px] font-semibold tracking-wide text-on-surface-variant uppercase">
                Profile
              </span>
              <select
                value={sim.profile}
                onChange={(event) =>
                  scaleSimulator.setProfile(event.target.value as Exclude<ScaleProfile, 'auto'>)
                }
                className={selectClass}
              >
                {PROFILE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="font-label-sm text-[10px] font-semibold tracking-wide text-on-surface-variant uppercase">
                Device baud
              </span>
              <select
                value={sim.baudRate}
                onChange={(event) => scaleSimulator.setBaudRate(Number(event.target.value))}
                className={selectClass}
              >
                {BAUD_RATES.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {mismatch ? (
            <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 font-label-sm text-[11px] text-on-surface">
              App baud is {scale.settings.baudRate}; device is {sim.baudRate} → no valid frames.
              Reconnect after changing.
            </p>
          ) : null}

          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={weightInput}
              onChange={(event) => setWeightInput(event.target.value)}
              className="h-8 w-20 rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-2 font-mono text-[12px] text-on-surface outline-none focus:border-primary"
            />
            <Button
              type="button"
              size="sm"
              onClick={() => scaleSimulator.place(Number.parseFloat(weightInput) || 0)}
              className="h-8"
            >
              Place
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => scaleSimulator.remove()}
              className="h-8 gap-1"
            >
              <Trash2 className="size-3.5" />
              Remove
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[1, 5, 10, 18.1].map((preset) => (
              <Button
                key={preset}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setWeightInput(String(preset))
                  scaleSimulator.place(preset)
                }}
                className="h-7 px-2 font-mono text-[11px]"
              >
                {preset} g
              </Button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-outline-variant/60 pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => scale.pressPrint()}
              className="h-8 gap-1.5"
            >
              <Printer className="size-3.5" />
              Press PRINT
            </Button>
            <label className="flex items-center gap-2 font-label-sm text-[11px] text-on-surface-variant">
              Overload
              <Switch
                checked={sim.overload}
                onCheckedChange={(checked) => scaleSimulator.setOverload(checked)}
              />
            </label>
          </div>

          {scale.rawLog.length > 0 ? (
            <pre className="max-h-24 overflow-auto rounded-lg border border-outline-variant/60 bg-surface-container-low px-2 py-1.5 font-mono text-[10px] leading-relaxed text-on-surface-variant">
              {scale.rawLog.slice(-8).join('\n')}
            </pre>
          ) : (
            <p className="font-label-sm text-[11px] text-on-surface-variant">
              {connected
                ? 'Connected — waiting for frames (check mode/baud).'
                : 'Not connected. Use Connect on the weight field or Settings.'}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
