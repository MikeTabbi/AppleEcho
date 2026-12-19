import { formatRatio, wcagLevel } from '../../design/color/contrast'
import { GlassSurface } from '../../design/materials/GlassSurface'
import { useEchoDesign } from '../../design/provider/context'
import { legibilityReport } from '../../design/themes/legibility'
import { Section } from './Section'

export function PaletteShowcase() {
  const { theme } = useEchoDesign()
  const report = legibilityReport(theme)
  const swatches: [string, string][] = [
    ['Canvas', theme.color.canvas],
    ['Surface', theme.color.surface],
    ['Text', theme.color.text],
    ['Muted', theme.color.textMuted],
    ['Accent', theme.color.accent],
    ['Accent alt', theme.color.accentAlt],
    ['Accent soft', theme.color.accentSoft],
    ['Glow', theme.color.glow],
  ]
  const checks: [string, number, number][] = [
    ['Text on canvas', report.textOnCanvas, 7],
    ['Text over the brightest light', report.textOnAmbient, 4.5],
    ['Text on glass, worst case', report.textOnGlass, 4.5],
    ['Muted text on glass, worst case', report.mutedOnGlass, 4.5],
    ['Accent on canvas (controls)', report.accentOnCanvas, 3],
  ]
  return (
    <Section
      id="palette"
      eyebrow="Colour"
      title={`${theme.name}, measured`}
      intro="Colour is chosen for feeling and checked for legibility. These ratios are calculated live from the active theme; the same thresholds run as automated tests."
    >
      <div className="grid gap-10 lg:grid-cols-2">
        <ul className="grid grid-cols-4 gap-x-4 gap-y-6">
          {swatches.map(([name, hex]) => (
            <li key={name} className="flex flex-col items-center gap-2 text-center">
              <span
                aria-hidden
                className="size-16 rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.25)]"
                style={{ background: hex }}
              />
              <span className="text-xs font-semibold">{name}</span>
              <span className="tabular text-[0.7rem] uppercase">{hex}</span>
            </li>
          ))}
        </ul>
        <GlassSurface className="p-6 sm:p-8">
          <table className="w-full text-sm">
            <caption className="text-left text-eyebrow uppercase text-ink-muted">Contrast</caption>
            <thead className="sr-only">
              <tr>
                <th>Pairing</th>
                <th>Ratio</th>
                <th>Level</th>
              </tr>
            </thead>
            <tbody>
              {checks.map(([label, ratio, minimum]) => (
                <tr key={label} className="border-t border-ink/10">
                  <td className="py-3 pr-4">{label}</td>
                  <td className="tabular py-3 text-right font-semibold">{formatRatio(ratio)}</td>
                  <td className="py-3 pl-4 text-right text-xs">
                    <span className={ratio >= minimum ? 'text-ink' : 'text-red-400'}>{wcagLevel(ratio)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassSurface>
      </div>
    </Section>
  )
}
