# USWA Landing Redesign Implementation Plan

> Execution: native source implementation with parallel image/video production and independent final review.

**Goal:** Deliver a USWA introduction closely following the DJI Dock 4 page composition, with generated studio/field imagery and locally playable motion films.
**Architecture:** Keep the existing React/Vite multipage setup. Update the landing App.tsx/App.css, FieldShowcase.tsx/FieldShowcase.css, metadata, local media, and related documentation. The console remains a separate app and destination.
**Tech Stack:** React, TypeScript, CSS, lucide-react, local PNG/MP4.
**Spec:** ../specs/2026-11-10-landing-redesign.md

## Constraints and review focus
- Preserve /console/ and repository destinations.
- Use white global navigation, sticky dark product navigation, a centered studio-drone hero, a black page, white/gray pills, a 960px media grid, and full-width chapter images.
- Use a screenshot carousel for the search workflow, tabs for live views/use cases, an AI accordion, and a static specifications table.
- Add a terrain-backed single-drone/server/browser connection concept, expandable feature cards, a generated tablet housing with real UI screenshots, and a six-icon capability panel. Keep these larger panels within 1200px and adapt them for mobile.
- Label terrain/device visuals as concepts; avoid implying live 3D terrain, relay drones, specialized encryption hardware, or device durability specifications.
- No unsupported product claims; all AI images and simulation examples labeled.
- Include fire-scene observation alongside missing-person searches. Limit the new copy to camera imagery, surrounding conditions, map locations, and access routes; do not add thermal-imaging or automatic-fire-detection claims.
- Avoid network tile backgrounds and external font dependency in landing.
- Check narrow and intermediate layouts, carousel controls, keyboard tabs, accordion controls, mobile-menu Escape focus, native dialog focus/Escape, reduced motion, and failed-video image fallback.
- Lazy-load motion media near the viewport, pause it offscreen and when the page is hidden, and ignore canceled play() requests during effect cleanup.
- Run production compilation and browser checks; no new test framework for this reversible presentation update.

## Tasks
- [x] Generate studio-drone, forest-search, and coast images in public/media.
- [x] Render separate repeatable 12-second seamless studio and forest motion MP4 files.
- [x] Implement the black product-page layout, dual navigation, media grid, carousel, tabs, accordion, static specifications, and responsive styling.
- [x] Update the design spec and README for the final composition and media assets.
- [x] Add the generated fire-response image, initially selected fire-scene use case, and matching introduction/tile/closing/metadata copy.
- [x] Update documentation for the fire-scene use case and its illustrated media.
- [x] Verify the production build after the fire-use-case addition (`npm run build`: TypeScript and Vite passed; landing and console outputs emitted).
- [x] Complete independent source review, including the four use-case tabs and fire-image labeling.
- [x] Finish browser verification and preview of the version preceding the field-showcase additions.
- [x] Add generated terrain/tablet assets, the connection concept, three feature expanders, tablet/phone scene, and six-icon capability panel.
- [x] Review the new field-showcase source for accessible controls, concept labels, and supported claims.
- [x] Update README and design documentation for the new sections and assets.
- [x] Verify the production build after the field-showcase additions.
- [x] Verify the new sections in the browser, including narrow layouts, diagram labels, tablet-screen alignment, and expansion controls; refresh the final preview.

## Field-showcase verification
- Fresh production build passed for both landing and console entries; scoped ESLint passed for App.tsx and FieldShowcase.tsx.
- Browser inspected at effective CSS widths of 1280, 745, 390, and 320px. The added sections have no horizontal page overflow; images load, diagram labels fit, and the tablet screen aligns with its generated frame.
- All three disclosure controls expand and collapse. Keyboard Enter opens the workspace card. Use-case arrow keys move selection and focus correctly and restore the fire scenario.
- Centered the mobile device heading, scaled the feature-card titles at narrow widths, constrained the existing console media width, and removed reveal translation to keep anchor positions stable.
- Updated previews: docs/previews/landing-field-device.jpg and docs/previews/landing-capabilities.jpg. These show generated hardware with the actual project UI and the six-feature icon panel.

## Verification evidence before the field-showcase additions
- Production build: TypeScript + Vite passed; both landing and console entries emitted.
- Browser: 1280px desktop, 820px intermediate, and 390px mobile inspected; no horizontal overflow observed.
- Search carousel, live-view keyboard tabs, AI accordion, fire-use-case selection, mobile menu Escape/focus return verified.
- Studio MP4 played for 12 seconds; pause/resume worked; offscreen videos paused. Native video dialog played, Escape closed it, and focus returned to its opener.
- Reduced-motion and failed-media fallback checked in source review; not emulated in the browser.
- Desktop preview saved to docs/previews/landing-desktop.jpg; live preview left open at http://localhost:5173/.
