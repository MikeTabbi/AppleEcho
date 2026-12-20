/*
 * The few Node.js APIs the build-time session plugin and its tests use. Declared here instead of
 * installing @types/node: the plugin needs five functions, and a dependency for them is not worth
 * its weight (CLAUDE.md, "Every new dependency needs its licence, size and necessity checked").
 * Signatures match Node's own; widen this file only for code under build/.
 */

declare module 'node:fs' {
  interface Stats {
    mode: number
    uid: number
    isFile(): boolean
  }
  export function lstatSync(path: string): Stats
  export function readFileSync(path: string, encoding: 'utf8'): string
  export function writeFileSync(path: string, data: string, options?: { mode?: number }): void
  export function chmodSync(path: string, mode: number): void
  export function symlinkSync(target: string, path: string): void
  export function mkdtempSync(prefix: string): string
  export function rmSync(path: string, options?: { recursive?: boolean; force?: boolean }): void
}

declare module 'node:path' {
  export function join(...parts: string[]): string
  export function resolve(...parts: string[]): string
}

declare module 'node:os' {
  export function tmpdir(): string
}

declare const process: {
  env: Record<string, string | undefined>
  getuid?: () => number
  cwd(): string
}
