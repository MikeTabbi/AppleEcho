import { motion } from 'motion/react'
import { ArrowRight, Palette } from 'lucide-react'

import { GlassButton } from '../../design/materials/GlassButton'
import { GlassSurface } from '../../design/materials/GlassSurface'
import { EchoMark } from '../../design/motif/EchoMark'
import { rise, stagger } from '../../design/motion/variants'
import { navigate } from '../../app/route'
import { useDataset } from '../../lib/useDataset'
import { ProvenanceBadge } from '../design-lab/ProvenanceBadge'

/**
 * The app's front door until the Analytics dashboard exists (Phase 5): launch Wrapped for a year,
 * or open the Design Lab.
 */
export function Overview() {
  const dataset = useDataset()
  const years = dataset.status === 'ready' ? dataset.data.years : []
  const latest = years.at(-1)

  return (
    <div className="relative z-10 flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 pt-6">
        <div className="flex items-center gap-3">
          <EchoMark size={30} animated />
          <span className="type-display text-lg">AppleEcho</span>
        </div>
        <ProvenanceBadge />
      </header>

      <motion.main
        id="main"
        className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-6 py-16 text-center"
        variants={stagger(0.08)}
        initial="hidden"
        animate="visible"
      >
        <motion.div variants={rise} className="relative">
          <div aria-hidden className="echo-halo" />
          <EchoMark size={150} animated />
        </motion.div>
        <motion.p variants={rise} className="text-eyebrow mt-8 uppercase">
          AppleEcho Wrapped
        </motion.p>
        <motion.h1 variants={rise} className="type-display text-display mt-3">
          Your year in conversations
        </motion.h1>
        <motion.p variants={rise} className="font-narrative text-narrative mt-4 max-w-xl italic">
          Messages, FaceTime and the people in between, told as a story. Everything stays on this Mac.
        </motion.p>
        <motion.div variants={rise} className="mt-10 flex flex-wrap items-center justify-center gap-3">
          {latest ? (
            <GlassButton variant="primary" size="lg" icon={<ArrowRight size={18} />} onClick={() => navigate({ name: 'wrapped', year: latest })}>
              Play Wrapped {latest}
            </GlassButton>
          ) : (
            <GlassButton variant="primary" size="lg" disabled>
              {dataset.status === 'loading' ? 'Connecting…' : 'Local API offline'}
            </GlassButton>
          )}
          {years
            .filter((y) => y !== latest)
            .map((y) => (
              <GlassButton key={y} onClick={() => navigate({ name: 'wrapped', year: y })}>
                <span className="tabular">{y}</span>
              </GlassButton>
            ))}
        </motion.div>
        {dataset.status === 'error' ? (
          <motion.p variants={rise} className="glass mt-6 rounded-2xl px-4 py-2 text-sm" data-tier="thin">
            Start the local API with <code>make dev</code>, then reload.
          </motion.p>
        ) : null}
      </motion.main>

      <footer className="mx-auto w-full max-w-6xl px-6 pb-8">
        <GlassSurface tier="thin" className="flex flex-col gap-3 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>AppleEcho is an independent project, not affiliated with Apple Inc.</p>
          <a href="#/design-lab" className="inline-flex items-center gap-2 font-semibold underline-offset-4 hover:underline">
            <Palette size={16} aria-hidden /> Design Lab
          </a>
        </GlassSurface>
      </footer>
    </div>
  )
}
