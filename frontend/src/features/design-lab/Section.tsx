import type { ReactNode } from 'react'

interface SectionProps {
  id: string
  eyebrow: string
  title: string
  intro?: ReactNode
  children: ReactNode
}

export function Section({ id, eyebrow, title, intro, children }: SectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="py-14 md:py-20">
      <p className="flex items-center gap-2 text-eyebrow uppercase">
        <span aria-hidden className="size-1.5 rounded-full bg-accent" />
        {eyebrow}
      </p>
      <h2 id={`${id}-title`} className="type-display mt-3 text-title">
        {title}
      </h2>
      {intro ? <p className="mt-4 max-w-2xl leading-relaxed">{intro}</p> : null}
      <div className="mt-10">{children}</div>
    </section>
  )
}
