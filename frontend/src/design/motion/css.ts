import type { CssVariables } from '../themes/cssVariables'
import { duration, ease } from './tokens'

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

/** Motion tokens as CSS variables (--ae-duration-*, --ae-ease-*), so CSS and JS share one source. */
export function motionCssVariables(): CssVariables {
  const variables: CssVariables = {}
  for (const [name, seconds] of Object.entries(duration)) {
    variables[`--ae-duration-${kebab(name)}`] = `${Math.round(seconds * 1000)}ms`
  }
  for (const [name, curve] of Object.entries(ease)) {
    variables[`--ae-ease-${kebab(name)}`] = `cubic-bezier(${curve.join(', ')})`
  }
  return variables
}
