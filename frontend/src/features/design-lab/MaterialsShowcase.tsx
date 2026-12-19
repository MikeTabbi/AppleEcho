import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from 'lucide-react'

import { GlassButton, GlassIconButton } from '../../design/materials/GlassButton'
import { GlassSurface } from '../../design/materials/GlassSurface'
import { EchoMark } from '../../design/motif/EchoMark'
import type { GlassTier } from '../../design/themes/types'
import { Section } from './Section'

const TIERS: { tier: GlassTier; blur: string; usage: string; offset: string }[] = [
  { tier: 'thin', blur: '12px', usage: 'Controls and pills floating over a scene.', offset: 'md:mt-0' },
  { tier: 'regular', blur: '22px', usage: 'Panels, drill-downs and overlays.', offset: 'md:mt-10' },
  { tier: 'thick', blur: '36px', usage: 'Dense reading surfaces over busy light.', offset: 'md:mt-20' },
]

export function MaterialsShowcase() {
  return (
    <Section
      id="materials"
      eyebrow="Materials"
      title="Glass that stays readable"
      intro="CSS glass: backdrop blur, saturation, a rim of light and a soft shadow. It suggests refraction; it is not Apple's native Liquid Glass. Each theme's text is tested against its brightest possible backdrop."
    >
      <div className="relative overflow-hidden rounded-[2.5rem] p-6 sm:p-10">
        <div aria-hidden className="absolute inset-0">
          <span className="table-light -top-24 -left-16" style={{ background: 'radial-gradient(closest-side, var(--ae-ambient-1), transparent)' }} />
          <span className="table-light top-10 right-0" style={{ background: 'radial-gradient(closest-side, var(--ae-ambient-3), transparent)', animationDelay: '-5s' }} />
          <span className="table-light -bottom-40 left-1/3" style={{ background: 'radial-gradient(closest-side, var(--ae-ambient-2), transparent)', animationDelay: '-9s' }} />
          <EchoMark size={520} className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-60" />
        </div>

        <div className="relative grid gap-6 md:grid-cols-3">
          {TIERS.map(({ tier, blur, usage, offset }) => (
            <GlassSurface key={tier} tier={tier} className={`p-6 ${offset}`}>
              <p className="text-eyebrow uppercase text-ink-muted">{tier}</p>
              <p className="type-display tabular mt-3 text-title">{blur}</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{usage}</p>
            </GlassSurface>
          ))}
        </div>

        <div className="relative mt-12 flex flex-wrap items-center gap-3">
          <GlassButton variant="primary" size="lg" icon={<Play size={18} />}>
            Begin
          </GlassButton>
          <GlassButton icon={<RotateCcw size={16} />}>Replay</GlassButton>
          <span aria-hidden className="mx-2 hidden h-6 w-px bg-ink/20 sm:block" />
          <GlassIconButton label="Previous scene" icon={<ChevronLeft size={20} />} />
          <GlassIconButton label="Pause" icon={<Pause size={18} />} />
          <GlassIconButton label="Next scene" icon={<ChevronRight size={20} />} />
          <GlassIconButton label="Exit presentation" icon={<X size={18} />} />
        </div>
      </div>
    </Section>
  )
}
