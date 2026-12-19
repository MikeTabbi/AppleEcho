import { SegmentedControl } from '../../../design/materials/SegmentedControl'
import { usePlayerActions } from './actions'

/** Year choice, offered only when the dataset has more than one year. */
export function YearPicker({ year }: { year: number }) {
  const { years, selectYear } = usePlayerActions()
  if (years.length < 2) return null
  return (
    <SegmentedControl
      label="Year"
      value={String(year)}
      options={years.map((y) => ({ value: String(y), label: <span className="tabular">{y}</span> }))}
      onChange={(value) => selectYear(Number(value))}
    />
  )
}
