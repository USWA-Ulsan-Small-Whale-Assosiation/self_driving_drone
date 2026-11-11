#!/usr/bin/env python3
"""Render a silent, seamless camera move from the project's AI concept still.

Uses FFmpeg for all image/video processing. Python only constructs the command.
Run with a system FFmpeg, FFMPEG_BINARY, or Python's imageio-ffmpeg package:
  python3 scripts/render-brand-film.py
"""

import argparse
import os
from pathlib import Path
import shutil
import subprocess


ROOT = Path(__file__).resolve().parents[1]
FPS = 24
DURATION = 12
FRAMES = FPS * DURATION


def encoder_path(explicit: str | None) -> str:
    candidate = explicit or os.environ.get("FFMPEG_BINARY") or shutil.which("ffmpeg")
    if candidate:
        return candidate
    try:
        from imageio_ffmpeg import get_ffmpeg_exe

        return get_ffmpeg_exe()
    except ImportError as error:
        raise SystemExit(
            "FFmpeg is required. Set FFMPEG_BINARY or install imageio-ffmpeg "
            "in a temporary virtual environment; see scripts/brand-film.md."
        ) from error


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ffmpeg", help="Path to an FFmpeg executable")
    parser.add_argument("--input", type=Path, default=ROOT / "public/media/search-hero.png")
    parser.add_argument("--output", type=Path, default=ROOT / "public/media/search-film.mp4")
    args = parser.parse_args()
    if not args.input.is_file():
        parser.error(f"Source still does not exist: {args.input}")
    args.output.parent.mkdir(parents=True, exist_ok=True)

    # One complete periodic cycle in exactly 288 frames. The next virtual frame
    # equals frame zero, preserving position and velocity at the loop boundary.
    # Supersampling keeps the tiny camera movement smooth at 720p output.
    phase = f"2*PI*on/{FRAMES}"
    filters = (
        "scale=3840:2160:force_original_aspect_ratio=increase:flags=lanczos,"
        "crop=3840:2160,"
        f"zoompan=z='1.05-0.025*cos({phase})':"
        f"x='iw/2-iw/zoom/2+iw*0.004*sin({phase})':"
        f"y='ih/2-ih/zoom/2+ih*0.002*sin({phase})':"
        f"d={FRAMES}:s=1280x720:fps={FPS},format=yuv420p"
    )
    command = [
        encoder_path(args.ffmpeg), "-hide_banner", "-y", "-i", str(args.input),
        "-vf", filters, "-frames:v", str(FRAMES), "-an", "-c:v", "libx264",
        "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p",
        "-profile:v", "high", "-level:v", "3.1", "-movflags", "+faststart",
        "-map_metadata", "-1", "-metadata", "title=USWA AI search concept film",
        "-metadata", "comment=Deterministic camera motion from an AI-generated concept still; not flight footage.",
        str(args.output),
    ]
    subprocess.run(command, check=True)
    size = args.output.stat().st_size
    print(f"Rendered {args.output}: {DURATION}s, {FPS}fps, 1280x720, H.264, {size:,} bytes")


if __name__ == "__main__":
    main()
