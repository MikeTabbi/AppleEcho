# 0003. Frontend: React, TypeScript 6, Vite, Tailwind CSS

**Status:** Accepted · **Date:** 2026-12-19

## Context
The brief names React, TypeScript, Vite, Tailwind CSS, Motion and Lucide. The UI must render well in WebKit (WKWebView for Tauri) and pass strict type, lint and test checks.

## Decision
- React 19.3.1, Vite 8.4.4 with `@vitejs/plugin-react` 6.3.1, Tailwind CSS 4.3.5 (`@tailwindcss/vite`), and Lucide icons through lucide-react 1.94.0 (ISC). Motion is covered in [ADR 0004](0004-animation-library-ownership.md).
- **TypeScript 6.0.3, pinned `~6.0.3`.** TypeScript 7.1.2 exists, but typescript-eslint 8.76.0 requires `>=4.8.4 <6.1.0`. Move to 7 when typescript-eslint supports it. Settings: strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`, `verbatimModuleSyntax`.
- Quality tools: ESLint 10 with typescript-eslint, react-hooks (v7 recommended rules) and react-refresh. Vitest 5 with jsdom and Testing Library.
- Fonts bundled from Fontsource (OFL-1.1): Bricolage Grotesque (variable) and Instrument Serif.
- The dev and preview servers bind to 127.0.0.1 with fixed ports. A build-only plugin injects the Content-Security-Policy.

## Consequences
- Tailwind generates only classes written out in full, so dynamic class names are forbidden (a code-review rule, see CLAUDE.md).
- All npm packages at adoption use permissive licences (MIT, ISC, Apache-2.0 for TypeScript, OFL-1.1 for the fonts).

## Alternatives considered
- **CSS Modules or vanilla-extract:** fine, but the brief names Tailwind, and Tailwind 4's `@theme` fits the token model well ([ADR 0008](0008-theme-tokens-as-css-variables.md)).
- **TypeScript 7 without type-aware linting:** rejected; linting React hooks and types matters more than the newest compiler.
