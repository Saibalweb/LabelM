import { Check, Pause, Play, PlugZap, Unplug } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useWeighingScale } from '@/hooks/useWeighingScale'
import { formatWeight } from '@/lib/format'
import { cn } from '@/lib/utils'

interface ScaleStatusChipProps {
  className?: string
  onUse?: (grams: number) => void
}

export function ScaleStatusChip({ className, onUse }: ScaleStatusChipProps) {
  const scale = useWeighingScale()
  const reading = scale.reading
  const connected = scale.status === 'connected'
  const overload = reading?.overload === true
  const stable = connected && !!reading && reading.stable && !overload
  const settling = connected && !!reading && !reading.stable && !overload

  const dotClass = !connected
    ? 'bg-outline'
    : overload
      ? 'bg-destructive'
      : stable
        ? 'bg-emerald-500'
        : 'bg-amber-500'

  const label = !scale.supported && !scale.mockEnabled
    ? 'Use Chrome or Edge for scale input'
    : scale.detecting
      ? `Scanning ${scale.detecting.config.baudRate} baud…`
      : scale.status === 'connecting' || scale.busy
        ? 'Connecting…'
        : scale.status === 'error'
          ? (scale.error ?? 'Scale error')
          : connected
            ? overload
              ? 'Overload'
              : stable
                ? 'Stable'
                : settling
                  ? 'Weighing…'
                  : 'Connected — waiting for data'
            : 'Scale not connected'

  const weightText = !connected || !reading
    ? '—'
    : overload
      ? 'OL'
      : `${formatWeight(reading.weightGrams)} g`

  const canUse = connected && !!reading && !overload && reading.weightGrams > 0

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2',
        className
      )}
    >
      <span className="inline-flex items-center gap-2 font-label-sm text-label-sm text-on-surface-variant">
        <span
          className={cn(
            'size-2 rounded-full',
            dotClass,
            settling && 'animate-pulse'
          )}
        />
        {label}
      </span>

      <span
        className={cn(
          'font-mono font-label-md text-label-md font-semibold tabular-nums',
          overload ? 'text-destructive' : stable ? 'text-emerald-600' : 'text-on-surface'
        )}
      >
        {weightText}
      </span>

      <span className="ml-auto flex items-center gap-1.5">
        {!connected && (scale.supported || scale.mockEnabled) ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={scale.busy || !!scale.detecting}
            onClick={() => void scale.connect()}
            className="h-7 gap-1.5"
          >
            <PlugZap className="size-3.5" />
            Connect scale
          </Button>
        ) : null}

        {connected ? (
          <>
            {onUse ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canUse}
                onClick={() => {
                  if (!reading) return
                  onUse(reading.weightGrams)
                  scale.useCurrent()
                }}
                className="h-7 gap-1.5"
              >
                <Check className="size-3.5" />
                Use
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={scale.togglePause}
              aria-label={scale.paused ? 'Resume auto-fill' : 'Pause auto-fill'}
              title={scale.paused ? 'Resume auto-fill' : 'Pause auto-fill'}
              className="h-7 gap-1.5"
            >
              {scale.paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
              {scale.paused ? 'Paused' : 'Pause'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => void scale.disconnect()}
              aria-label="Disconnect scale"
              title="Disconnect scale"
              className="h-7 w-7"
            >
              <Unplug className="size-3.5" />
            </Button>
          </>
        ) : null}

        {scale.status === 'error' && (scale.supported || scale.mockEnabled) ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void scale.connect()}
            className="h-7"
          >
            Retry
          </Button>
        ) : null}
      </span>
    </div>
  )
}
