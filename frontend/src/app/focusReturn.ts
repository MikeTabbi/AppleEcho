/**
 * Focus restoration across screens. The overview and the player are separate screens, so the
 * element that opened Wrapped no longer exists when Wrapped closes. The opener records a stable key
 * (`data-focus-key`), and the screen that comes back focuses the element with that key.
 */
let pending: string | null = null

export function rememberFocus(key: string): void {
  pending = key
}

/** Focus the remembered element if this screen has it; returns whether focus moved. */
export function restoreFocus(root: ParentNode = document): boolean {
  if (pending === null) return false
  const el = root.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(pending)}"]`)
  if (!el) return false
  pending = null
  el.focus({ preventScroll: true })
  return true
}
