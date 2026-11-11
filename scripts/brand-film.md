# USWA concept films

`public/media/search-film.mp4` is rendered from the project's AI-generated
`public/media/search-hero.png`. It uses a deterministic, slow, periodic camera
move over that still. It is not real drone footage or generatively animated
flight footage. No text, overlays, or audio are baked into the film.

The 12-second loop contains 288 frames at 24 fps, encoded as H.264 High profile,
1280 × 720, yuv420p. MP4 faststart places playback metadata before video data.
The original PNG is kept untouched.

The delivered render is 1,240,632 bytes (1.24 MB). Verification decoded all 288
frames successfully, confirmed a 12.00-second duration and no audio stream,
and checked that the MP4 `moov` atom precedes `mdat`. At a 160 × 90 grayscale
inspection resolution, the last-to-first frame difference was 0.648 RMS levels
on a 0–255 scale, below the median adjacent-frame difference of 0.665.

## Studio hero loop

`public/media/drone-studio-film.mp4` uses the same periodic camera move over
`public/media/drone-studio.png`, the AI-generated black studio product image.
It is a separate asset; the original forest film remains available. The studio
PNG is unchanged, and the film contains no text, overlays, or audio.

The studio render is 570,579 bytes (0.57 MB), 12.00 seconds, 288 frames at 24 fps,
1280 × 720, H.264 High profile / yuv420p. All frames decoded successfully. Its
`moov` atom appears before `mdat`, confirming faststart. The last-to-first frame
difference was 0.431 RMS grayscale levels at 160 × 90, below the median adjacent
frame difference of 0.806.

Reproduce the studio version from the project directory:

```sh
/tmp/uswa-film-tools/bin/python scripts/render-brand-film.py \
  --input public/media/drone-studio.png \
  --output public/media/drone-studio-film.mp4
```

## Reproduce

With FFmpeg installed:

```sh
python3 scripts/render-brand-film.py
```

Without a system FFmpeg, use the encoder distributed by `imageio-ffmpeg` in a
temporary environment. This does not change project dependencies:

```sh
python3 -m venv /tmp/uswa-film-tools
/tmp/uswa-film-tools/bin/python -m pip install imageio-ffmpeg==0.8.1
/tmp/uswa-film-tools/bin/python scripts/render-brand-film.py
```

An existing encoder can also be supplied through `--ffmpeg /path/to/ffmpeg` or
the `FFMPEG_BINARY` environment variable. The script resolves default source
and output paths from its own location, so it can run from any directory.
