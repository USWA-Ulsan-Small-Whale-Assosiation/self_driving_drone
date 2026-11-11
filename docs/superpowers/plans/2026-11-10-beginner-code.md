# Beginner-friendly page code implementation plan

> **For agentic workers:** Use the execution and parallel-agent guidance to implement the independent tasks below.

**Goal:** Make every page easier for a React/TypeScript beginner to read while preserving its rendered quality and behavior.

**Architecture:** Keep existing page entry points, component interfaces, CSS, media, and API contracts. Expand dense expressions into named variables, ordinary functions, and explicit conditions; retain hooks and lifecycle safeguards where behavior depends on them.

**Tech Stack:** React, TypeScript, Vite, Leaflet.

**Spec:** User request in this chat: all pages should read like beginner-written code while delivering the same quality.

## Global constraints

- Preserve DOM structure, CSS classes, content, media, responsive layout, and accessibility.
- Preserve demo/live separation, asynchronous cleanup, map interactions, and command safety.
- No new dependencies or intentionally poor practices such as `any`, disabled lint rules, or removed error handling.
- This folder is not a Git checkout. Compare with the source copy at `/tmp/uswa-beginner-baseline`; do not initialize Git or create commits.

## Review focus

- Responsive desktop/mobile layouts remain visually equivalent.
- Tabs, accordions, menus, and dialogs retain keyboard and focus behavior.
- Demo findings, sort/filter/export, and mission actions remain equivalent.
- Map geometry, follow mode, drawing, and video lifecycles retain stable references where necessary.
- Real mode remains an HTTP client and never falls back to demo.

## Tasks

- [x] Establish baseline: run existing tests/lint/build and prepare before/after browser comparisons.
- [x] Simplify introduction: `src/App.tsx`, `src/FieldShowcase.tsx`; preserve markup and media.
- [x] Simplify console composition and panels: `src/console/App.tsx`, `src/console/components/*` except `MapView.tsx`; preserve public interfaces.
- [x] Simplify map and canvas presentation: `src/console/components/MapView.tsx`, `src/Flyover.tsx`; preserve geometry and effect dependencies.
- [x] Review hooks/helpers for straightforward readability improvements and add a short Korean code-reading guide to `README.md`.
- [x] Run `npm test`, `npm run lint`, `npm run build`; compare desktop/mobile pages and interactive states against baseline, then obtain independent code review.

## Execution notes

The user authorized the refactor. Proceed with reversible local edits and verification without an additional approval step. Existing behavioral tests and before/after comparisons are the appropriate checks for this behavior-preserving work; no implementation-mirroring tests are needed.


## Verification results

- Updated 26 source files; all 11 CSS files match the original byte for byte. Media and dependency declarations were not edited.
- `npm test`: 13/13 passing. `npm run lint` and `npm run build`: exit 0.
- Desktop 1440×900 and mobile 390×844: 24 before/after states match in screenshots and visible-element layout/style snapshots. Changing video frames were masked in screenshots; video lifecycle changes were separately reviewed. Reduced-motion and fixed-time settings made these comparisons repeatable.
- Browser interactions passed on both versions: tabs/keyboard, carousel, expandable cards, mobile menu, findings filter/sort/detail, chat, stop, layout persistence, light theme, polygon drawing/undo/save, restart confirmation, and demo network isolation.
- A simulated unavailable backend displayed the same real-mode page in both versions without enabling demo.
- Pure helper differential checks: 1,172 scenarios match. Flyover: 60 exact canvas-command traces and coordinate conversions match.
- Independent review of every changed source file found no actionable regressions.
- The temporary baseline server needed explicit filesystem access to shared font files. After correcting the comparison setup, font and screenshot differences disappeared. No product CSS adjustment was made.
