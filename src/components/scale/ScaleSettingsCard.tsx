import { Scale as ScaleIcon, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { SectionHeader } from '@/components/settings/SectionHeader'
import { ScaleStatusChip } from '@/components/scale/ScaleStatusChip'
import { useWeighingScale } from '@/hooks/useWeighingScale'
import { BAUD_RATES, SCALE_PROFILES, type ScaleProfile } from '@/lib/scale/types'
import { cn } from '@/lib/utils'

const fieldClass =
  'h-10 w-full rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3 font-sans text-[13px] text-on-surface outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60'

const PROFILE_LABELS: Record<ScaleProfile, string> = {
  auto: 'Auto-detect format',
  essae: 'Essae / GEC — ST,GS,+00018.10 g',
  numeric: 'Numeric only — +00018.10 g',
  aandd: 'A&D — ST,+00018.10 g',
}

export function ScaleSettingsCard() {
  const scale = useWeighingScale()
  const detecting = scale.detecting
  const canDetect = !scale.busy && !detecting && (scale.supported || scale.mockEnabled)
  const setupHint =
    scale.mockEnabled
      ? 'Simulator is on. Turn it off before connecting a real scale.'
      : 'Scale setup: continuous output, grams, stable flag on. Baud defaults to 9600.'

  return (
    <section className="space-y-4">
      <SectionHeader
        icon={<ScaleIcon className="size-5" />}
        title="Weighing scale"
        description="Connect a weighing machine to auto-fill the label weight."
      />

      <div className="space-y-4 rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
        <ScaleStatusChip />

        {!scale.supported && !scale.mockEnabled ? (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 font-body-sm text-body-sm text-on-surface">
            Scale input needs Chrome or Edge on a desktop, served over HTTPS (or localhost). Manual
            weight entry still works.
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5">
            <span className="font-label-sm text-label-sm font-semibold tracking-wide text-on-surface-variant uppercase">
              Baud rate
            </span>
            <select
              value={scale.settings.baudRate}
              disabled={detecting != null}
              onChange={(event) => scale.updateSettings({ baudRate: Number(event.target.value) })}
              className={fieldClass}
            >
              {BAUD_RATES.map((rate) => (
                <option key={rate} value={rate}>
                  {rate} baud
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1.5">
            <span className="font-label-sm text-label-sm font-semibold tracking-wide text-on-surface-variant uppercase">
              Frame format
            </span>
            <select
              value={scale.settings.profile}
              onChange={(event) =>
                scale.updateSettings({ profile: event.target.value as ScaleProfile })
              }
              className={fieldClass}
            >
              {SCALE_PROFILES.map((profile) => (
                <option key={profile} value={profile}>
                  {PROFILE_LABELS[profile]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Button
            type="button"
            variant="outline"
            disabled={!canDetect}
            onClick={async () => {
              const baud = await scale.detectBaud()
              if (baud != null) toast.success(`Connected at ${baud} baud`)
            }}
            className="h-10 gap-2 rounded-lg border-outline-variant font-label-md text-label-md"
          >
            <Wand2 className="size-4" />
            {detecting
              ? `Scanning ${detecting.config.baudRate} baud (${detecting.index + 1}/${detecting.total || 1})…`
              : 'Auto-detect baud'}
          </Button>

          <label className="flex items-center gap-2.5 font-body-sm text-body-sm text-on-surface">
            <Switch
              checked={scale.settings.autoFill}
              onCheckedChange={(checked) => scale.updateSettings({ autoFill: checked })}
            />
            Auto-fill when stable
          </label>

          <label className="flex items-center gap-2.5 font-body-sm text-body-sm text-on-surface">
            <Switch
              checked={scale.settings.autoConnect}
              onCheckedChange={(checked) => scale.updateSettings({ autoConnect: checked })}
            />
            Connect automatically on Create
          </label>
        </div>

        <p className={cn('font-body-sm text-body-sm text-on-surface-variant')}>{setupHint}</p>

        {scale.error ? (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 font-body-sm text-body-sm text-destructive">
            {scale.error}
          </p>
        ) : null}

        {scale.mockAvailable ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant/70 bg-surface-container-low px-3 py-2.5">
            <div>
              <p className="font-body-sm text-body-sm font-medium text-on-surface">
                Scale simulator
              </p>
              <p className="font-label-sm text-label-sm text-on-surface-variant">
                Development only — emits fake frames without hardware.
              </p>
            </div>
            <Switch
              checked={scale.mockEnabled}
              onCheckedChange={(checked) => scale.setMockEnabled(checked)}
            />
          </div>
        ) : null}

        {scale.rawLog.length > 0 ? (
          <details className="rounded-lg border border-outline-variant/70 bg-surface-container-low px-3 py-2">
            <summary className="cursor-pointer font-label-sm text-label-sm font-semibold text-on-surface-variant">
              Raw serial log ({scale.rawLog.length})
            </summary>
            <pre className="mt-2 max-h-40 overflow-auto font-mono text-[11px] leading-relaxed text-on-surface-variant">
              {scale.rawLog.join('\n')}
            </pre>
          </details>
        ) : null}
      </div>
    </section>
  )
}
