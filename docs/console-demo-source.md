# Console city demo footage

Verified on 2026-11-10. This is licensed stock aerial footage used only as a visual example. It is **not a USWA mission recording**, and it does not correspond to the console's simulated position, route, speed, targets, or detections.

- Creator: [Ricky Esquivel](https://www.pexels.com/@rickyesquivel/)
- Source: [Aerial Footage Of Buildings In A City At Daytime — Pexels video 3143826](https://www.pexels.com/video/aerial-footage-of-buildings-in-a-city-at-daytime-3143826/)
- Public original: [Pexels MP4](https://videos.pexels.com/video-files/3143826/3143826-uhd_2562_1440_24fps.mp4), reached through the source page's Free download link.
- License: [Pexels License](https://www.pexels.com/license/). The official source marks this asset free to use. The license permits downloading, modifying, and using videos in websites/apps without mandatory attribution. Do not imply creator/subject endorsement or redistribute it as a stock-video service. Credit is included here voluntarily.
- Provenance: the official page identifies drone footage of an urban landscape and tags Barcelona, Spain. It was published in October 2019; the original MP4 contains a 2019-10-28 creation timestamp. This is existing camera footage, not generated imagery.

## Local derivative

- File: `public/video/console-demo-city.mp4`
- 1920×1080, H.264 High / yuv420p, 24000/1001 fps, 176 frames, approximately 7.34 seconds.
- Size: 8,580,151 bytes (8.18 MiB).
- Changes: resized from the 2562×1440 source, removed audio, encoded with x264 CRF 20 and MP4 fast-start. No generated frames, overlays, color changes, or speed changes.
- SHA-256: `32f169562774cdf37f776cc3423f0afa0eb988aefba6d09ce0d302bfccb874f1`
- Verification: inspected a decoded frame and fully decoded all 176 frames successfully with FFmpeg. `ffprobe` was not installed; FFmpeg's stream inspection supplied the metadata above.

Suggested persistent UI label: **예시 항공 영상 · 실제 임무 아님**. Keep demo telemetry clearly labeled as simulated and independent of this footage.
