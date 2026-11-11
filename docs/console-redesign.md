# Console redesign — 2026-11-10

The console composition follows the DJI FlightHub 2 reference while retaining the existing React/TypeScript, Leaflet, HTTP API, and MJPEG integration.

## Layout and controls

- Neutral charcoal surfaces, white text, and blue functional accents. Pretendard is the primary font; standard label, control, and body sizes are 11, 12, and 13px.
- A 40px header sits above the workspace. The default desktop view places the map above evidence on the left, a 36px tool rail in the middle, and the large camera view on the right.
- The fleet and mission panel is collapsible and starts closed. Its header button reveals device status, readiness, and mission controls.
- `video-main` is the initial layout; saved user layout preferences take precedence. Map/video swapping, single-view modes, keyboard shortcuts, responsive layouts, and theme preferences remain available.
- During an active desktop mission, one visible stop action sits in the main viewport. Modal controls retain access to stop when a dialog covers that viewport.
- Evidence rows share candidate numbers with map markers. Filtering, sorting, detail review, location actions, and filtered CSV export remain connected.

## Live connection and demo

The default `/console/` route keeps the existing real HTTP API and MJPEG behavior. Connection failures never switch the application into demo mode. Offline target drafts remain editable; transmission and device commands require a connection. No battery or altitude fields were added to the API.

Only `/console/?demo=1` enables the isolated in-memory adapter. Start, stop, restart, and target updates stay local and reset on reload. The aerial video and three extracted evidence frames are licensed stock footage, labeled **예시 항공 영상 · 실제 임무 아님**. Positions, routes, scores, and target conditions are fictional and do not correspond to the footage's location. No actual detection or AI analysis is performed. Existing external map tiles remain in use. Asset provenance and license details are in [console-demo-source.md](console-demo-source.md).

## Verification record

Final checks: `npm test` passed all 13 tests, including session resets, telemetry continuity, polygon bounds, network isolation, and CSV handling. Production build and whole-project ESLint passed.

Final integration: 13 tests, production build, and whole-project ESLint passed. Browser checks covered 1440×760, 1280×560, and 390×844; no horizontal document overflow at the compact desktop and phone sizes. Verified fleet toggle, view swapping, evidence modal/selection, demo stop/restart and evidence reset. Browser fullscreen was unavailable in the embedded browser; the video-only layout remained usable. Landing screenshots now use the current console. The actual backend was unavailable and live drone commands were not tested.

Demo opens with fleet details collapsed. The real console opens that panel so connection status and retry remain visible.
