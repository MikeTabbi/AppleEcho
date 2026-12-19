import { motion } from 'motion/react'

import { spring } from '../../design/motion/tokens'
import { useEchoDesign } from '../../design/provider/context'
import { themeList } from '../../design/themes/themes'
import { Section } from './Section'

export function ThemePicker() {
  const { theme, setThemeId } = useEchoDesign()
  return (
    <Section
      id="themes"
      eyebrow="Themes"
      title="Six environments, one language"
      intro="Each theme defines colour, light, glass, particles, type and motion feel. Scenes read the active theme and never hard-code one. Switch themes and watch every colour travel instead of snapping."
    >
      <fieldset>
        <legend className="sr-only">Theme</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {themeList.map((option) => {
            const selected = option.id === theme.id
            return (
              <label
                key={option.id}
                className="relative flex cursor-pointer flex-col items-center gap-3 rounded-[1.75rem] p-5 text-center"
              >
                <input
                  type="radio"
                  name="theme"
                  value={option.id}
                  checked={selected}
                  onChange={() => setThemeId(option.id)}
                  className="peer sr-only"
                />
                {selected ? (
                  <motion.span
                    layoutId="theme-selection"
                    aria-hidden
                    className="glass absolute inset-0"
                    data-tier="thin"
                    transition={spring.gentle}
                  />
                ) : null}
                <span
                  aria-hidden
                  className="theme-orb relative"
                  style={{
                    '--orb-1': option.ambient.colors[0],
                    '--orb-2': option.ambient.colors[1],
                    '--orb-3': option.ambient.colors[2],
                    '--orb-4': option.ambient.colors[3],
                  }}
                />
                <span className="relative text-sm font-semibold">{option.name}</span>
                <span className="relative text-xs capitalize">{option.scheme}</span>
              </label>
            )
          })}
        </div>
      </fieldset>
      <p aria-live="polite" className="mt-8 font-narrative text-narrative italic">
        {theme.mood}
      </p>
    </Section>
  )
}
