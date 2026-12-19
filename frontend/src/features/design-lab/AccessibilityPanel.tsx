import { GlassSurface } from '../../design/materials/GlassSurface'
import { SegmentedControl } from '../../design/materials/SegmentedControl'
import { type AccessibilityKey, type Preference, useEchoDesign } from '../../design/provider/context'
import { Section } from './Section'

const SETTINGS: { key: AccessibilityKey; title: string; detail: string }[] = [
  {
    key: 'reduceMotion',
    title: 'Reduce motion',
    detail: 'Movement becomes fades. Ambient light and ripples hold still.',
  },
  {
    key: 'reduceTransparency',
    title: 'Reduce transparency',
    detail: 'Glass turns solid and the ambient light softens.',
  },
  {
    key: 'increaseContrast',
    title: 'Increase contrast',
    detail: 'Solid surfaces, stronger edges, full-strength secondary text.',
  },
]

const OPTIONS: readonly { value: Preference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
]

export function AccessibilityPanel() {
  const { preferences, setPreference, accessibility } = useEchoDesign()
  return (
    <Section
      id="accessibility"
      eyebrow="Accessibility"
      title="Every effect has a calmer twin"
      intro="AppleEcho follows your Mac's accessibility settings where the browser reports them, and lets you override each one here."
    >
      <div className="grid gap-6 md:grid-cols-3">
        {SETTINGS.map(({ key, title, detail }) => (
          <GlassSurface key={key} className="flex flex-col gap-5 p-6">
            <div>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-muted">{detail}</p>
            </div>
            <SegmentedControl
              label={title}
              value={preferences[key]}
              options={OPTIONS}
              onChange={(value) => setPreference(key, value)}
            />
            <p className="text-xs text-ink-muted">
              Currently {accessibility[key] ? 'on' : 'off'}
              {preferences[key] === 'system' ? ', following the system setting' : ''}
            </p>
          </GlassSurface>
        ))}
      </div>
    </Section>
  )
}
