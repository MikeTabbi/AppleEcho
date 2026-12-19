import { sceneSeed } from './seed'
import type { PlannedScene, StoryDefinition, StoryPlan, WrappedInput } from './types'
import type { ThemeId } from '../../design/themes/types'

export interface PlanOptions {
  /** Story ids the user chose to hide. */
  hidden?: readonly string[]
  /** A theme the user picked for the whole story; otherwise each scene uses its own. */
  themeOverride?: ThemeId | null
}

/**
 * Decide which scenes play, in what order, with which theme and seed. Pure and deterministic:
 * the same input and definitions always give the same plan, which is what makes replay exact.
 */
export function plan(
  input: WrappedInput,
  definitions: readonly StoryDefinition[],
  options: PlanOptions = {},
): StoryPlan {
  const ids = new Set<string>()
  for (const definition of definitions) {
    if (ids.has(definition.id)) throw new Error(`Duplicate story id: ${definition.id}`)
    ids.add(definition.id)
  }

  const scenes: PlannedScene[] = []
  const skipped: StoryPlan['skipped'] = []
  const ordered = [...definitions].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))

  for (const definition of ordered) {
    if (options.hidden?.includes(definition.id)) {
      skipped.push({ id: definition.id, reason: 'user-hidden', detail: 'Hidden by the user' })
      continue
    }
    const result = definition.eligible(input)
    if (!result.ok) {
      skipped.push({ id: definition.id, reason: result.reason, detail: result.detail })
      continue
    }
    const theme =
      options.themeOverride ??
      (typeof definition.theme === 'function' ? definition.theme(result.data) : definition.theme)
    scenes.push({
      definition,
      data: result.data,
      theme,
      seed: sceneSeed(input.year, definition.id),
      duration: definition.duration.sequence + definition.duration.hold,
    })
  }
  return { year: input.year, scenes, skipped }
}
