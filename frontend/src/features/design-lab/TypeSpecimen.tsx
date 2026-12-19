import { useState } from 'react'

import { GlassSurface } from '../../design/materials/GlassSurface'
import { typeRoles } from '../../design/tokens/typography'
import { Section } from './Section'

const SAMPLES: Record<(typeof typeRoles)[number]['token'], string> = {
  hero: '2026',
  display: 'Your year in echoes',
  title: 'A year of conversations',
  narrative: 'Some conversations never really end.',
  eyebrow: 'Scene 01 · Your echo begins',
}

// Literal class names: Tailwind only generates classes it can find written out in full.
const SIZE_CLASS: Record<(typeof typeRoles)[number]['token'], string> = {
  hero: 'text-hero',
  display: 'text-display',
  title: 'text-title',
  narrative: 'text-narrative',
  eyebrow: 'text-eyebrow',
}

const FACE_CLASS = {
  display: 'type-display',
  narrative: 'font-narrative italic',
  interface: 'font-sans uppercase',
} as const

export function TypeSpecimen() {
  const [weight, setWeight] = useState(680)
  const [width, setWidth] = useState(100)
  return (
    <Section
      id="type"
      eyebrow="Typography"
      title="Cinematic type, quiet voice"
      intro="Bricolage Grotesque carries numbers and titles; its weight, width and optical-size axes let type move. Instrument Serif tells the story. The system face handles everything small."
    >
      <div className="space-y-14">
        <dl className="space-y-8">
          {typeRoles.map(({ role, token, face, usage }) => (
            <div key={token} className="grid gap-3 border-t border-ink/15 pt-6 sm:grid-cols-[11rem_1fr]">
              <dt className="text-sm">
                <span className="block font-semibold">{role}</span>
                <span className="mt-1 block">{usage}</span>
              </dt>
              <dd className={`${FACE_CLASS[face]} ${SIZE_CLASS[token]} min-w-0 text-balance`}>{SAMPLES[token]}</dd>
            </div>
          ))}
        </dl>

        <GlassSurface className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.6fr_1fr] lg:items-center lg:gap-12">
          <div className="min-w-0">
            <p className="text-eyebrow uppercase text-ink-muted">Variable axes</p>
            <p
              className="type-display tabular mt-6 text-title sm:text-display"
              style={{ fontWeight: weight, fontStretch: `${width}%` }}
            >
              0123456789
            </p>
          </div>
          <div>
            <div className="space-y-5">
              <AxisSlider label="Weight" min={200} max={800} step={10} value={weight} onChange={setWeight} />
              <AxisSlider label="Width" min={75} max={100} step={1} value={width} onChange={setWidth} unit="%" />
            </div>
            <p className="mt-8 text-sm leading-relaxed text-ink-muted">
              Tabular figures keep every digit the same width, so numbers can count up in Wrapped
              without jittering.
            </p>
          </div>
        </GlassSurface>
      </div>
    </Section>
  )
}

interface AxisSliderProps {
  label: string
  min: number
  max: number
  step: number
  value: number
  unit?: string
  onChange: (value: number) => void
}

function AxisSlider({ label, min, max, step, value, unit = '', onChange }: AxisSliderProps) {
  return (
    <label className="block">
      <span className="flex justify-between text-sm">
        <span className="font-semibold">{label}</span>
        <span className="tabular text-ink-muted">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        className="mt-2 w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}
