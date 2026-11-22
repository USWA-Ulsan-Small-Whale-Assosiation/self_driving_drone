import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

type MotionMediaProps = {
  src: string;
  poster: string;
  label: string;
  className?: string;
};

function prefersReducedMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function MotionMedia({
  src,
  poster,
  label,
  className = "",
}: MotionMediaProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [failed, setFailed] = useState(false);
  const [load, setLoad] = useState(false);
  const showVideo = load && !failed;

  function togglePlayback() {
    setPaused(!paused);
  }

  function handleVideoError() {
    setFailed(true);
  }

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");

    function updateMotionPreference() {
      setPaused(preference.matches);
    }

    preference.addEventListener("change", updateMotionPreference);
    return function stopWatchingPreference() {
      preference.removeEventListener("change", updateMotionPreference);
    };
  }, []);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    function loadNearbyVideo(entries: IntersectionObserverEntry[]) {
      const entry = entries[0];
      if (entry.isIntersecting) {
        setLoad(true);
        observer.disconnect();
      }
    }

    // 화면 가까이 왔을 때만 영상 파일을 불러옵니다.
    const observer = new IntersectionObserver(loadNearbyVideo, {
      rootMargin: "200px",
    });
    observer.observe(element);
    return function stopWatchingDistance() {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) {
      return;
    }
    let visible = false;
    let disposed = false;

    function handlePlaybackError(error: unknown) {
      const playbackWasInterrupted =
        error instanceof DOMException && error.name === "AbortError";
      if (!disposed && !playbackWasInterrupted) {
        setPaused(true);
      }
    }

    const updatePlayback = () => {
      if (paused || !visible || document.hidden) {
        element.pause();
      } else {
        void element.play().catch(handlePlaybackError);
      }
    };

    function updateVisibility(entries: IntersectionObserverEntry[]) {
      const entry = entries[0];
      visible = entry.isIntersecting;
      updatePlayback();
    }

    const observer = new IntersectionObserver(updateVisibility);
    observer.observe(element);
    document.addEventListener("visibilitychange", updatePlayback);
    // 화면을 떠나면 재생과 감시를 멈추고, 늦게 끝난 재생 요청도 무시합니다.
    return function stopPlayback() {
      disposed = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", updatePlayback);
      element.pause();
    };
  }, [paused, load, failed]);

  return (
    <div ref={containerRef} className={`motion-media ${className}`}>
      <img
        src={poster}
        alt={label}
        loading={className === "hero-media" ? "eager" : "lazy"}
        fetchPriority={className === "hero-media" ? "high" : "auto"}
      />
      {showVideo && (
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          onError={handleVideoError}
        />
      )}
      {showVideo && (
        <button
          className="motion-button"
          type="button"
          aria-label={paused ? `${label} 재생` : `${label} 일시 정지`}
          onClick={togglePlayback}
        >
          {paused ? (
            <Play size={13} fill="currentColor" />
          ) : (
            <Pause size={13} fill="currentColor" />
          )}
        </button>
      )}
    </div>
  );
}
