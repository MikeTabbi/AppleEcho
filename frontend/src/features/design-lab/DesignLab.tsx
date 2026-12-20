import { motion } from 'motion/react'

import { GlassSurface } from '../../design/materials/GlassSurface'
import { EchoMark } from '../../design/motif/EchoMark'
import { rise, stagger } from '../../design/motion/variants'
import { AccessibilityPanel } from './AccessibilityPanel'
import { MaterialsShowcase } from './MaterialsShowcase'
import { MotionShowcase } from './MotionShowcase'
import { PaletteShowcase } from './PaletteShowcase'
import { PersonalityGallery } from './personalities/PersonalityGallery'
import { DataModeBadge } from '../../data/DataModeBadge'
import { ThemePicker } from './ThemePicker'
import { TypeSpecimen } from './TypeSpecimen'

/**
 * Phase 1's design-system review surface: every token, material and motion primitive in one
 * place, wired to the local API's provenance endpoint. It is not the Wrapped experience.
 */
export function DesignLab() {
  return (
    <div className="relative z-10 min-h-dvh">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="sticky top-4 z-30 mx-auto max-w-6xl px-4">
        <GlassSurface
          tier="thin"
          className="flex items-center justify-between gap-4 rounded-full py-2 pr-2 pl-4"
        >
          <div className="flex items-center gap-3">
            <EchoMark size={30} animated />
            <span className="type-display text-lg tracking-tight">AppleEcho</span>
            <span aria-hidden className="hidden h-4 w-px bg-ink/20 sm:block" />
            <span className="hidden text-eyebrow uppercase sm:block">Echo Design</span>
          </div>
          <DataModeBadge />
        </GlassSurface>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-6">
        <Hero />
        <ThemePicker />
        <PersonalityGallery />
        <TypeSpecimen />
        <MaterialsShowcase />
        <MotionShowcase />
        <PaletteShowcase />
        <AccessibilityPanel />
      </main>

      <footer className="mx-auto max-w-6xl px-6 pt-8 pb-16">
        <GlassSurface
          tier="thin"
          className="flex flex-col gap-2 p-5 text-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <p>
            AppleEcho is an independent project. It is not affiliated with, endorsed by, or
            sponsored by Apple Inc.
          </p>
          <p className="text-ink-muted">Runs entirely on this Mac · Numbers shown are synthetic</p>
        </GlassSurface>
      </footer>
    </div>
  )
}

function Hero() {
  return (
    <motion.section
      aria-labelledby="hero-title"
      className="grid items-center gap-12 py-20 md:grid-cols-[1.3fr_1fr] md:py-28"
      initial="hidden"
      animate="visible"
      variants={stagger(0.12, 0.15)}
    >
      <div>
        <motion.p variants={rise} className="flex items-center gap-2 text-eyebrow uppercase">
          <span aria-hidden className="size-1.5 rounded-full bg-accent-alt" />
          Phase 1 · Foundation
        </motion.p>
        <motion.h1 id="hero-title" variants={rise} className="type-display mt-5 text-hero">
          Echo Design
        </motion.h1>
        <motion.p variants={rise} className="mt-7 max-w-xl font-narrative text-narrative italic">
          A visual language for the stories your conversations tell: translucent, luminous, and
          always quietly in motion.
        </motion.p>
        <motion.p variants={rise} className="mt-6 max-w-lg leading-relaxed">
          The foundation for AppleEcho Wrapped and Analytics: themes, glass, type, motion and the
          echo motif, reviewed here before any story is told with them.
        </motion.p>
      </div>
      <motion.div variants={rise} className="relative mx-auto aspect-square w-full max-w-sm">
        <div aria-hidden className="echo-halo" />
        <EchoMark
          animated
          size={384}
          label="The AppleEcho mark: rings spreading outward from a single point"
          className="relative h-full w-full"
        />
      </motion.div>
    </motion.section>
  )
}
