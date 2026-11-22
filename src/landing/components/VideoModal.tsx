import { useEffect, useRef, type MouseEvent } from "react";
import { X } from "lucide-react";
import type { Film } from "../films";

type VideoModalProps = {
  film: Film;
  onClose: () => void;
};

export function VideoModal({ film, onClose }: VideoModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const playerRef = useRef<HTMLVideoElement>(null);

  function closeDialog() {
    dialogRef.current?.close();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) {
      closeDialog();
    }
  }

  useEffect(() => {
    const video = playerRef.current;
    const previousOverflow = document.body.style.overflow;
    dialogRef.current?.showModal();
    document.body.style.overflow = "hidden";

    function handleAutoplayFailure() {
      // 자동 재생이 막혀도 영상의 재생 버튼은 계속 사용할 수 있습니다.
    }

    void video?.play().catch(handleAutoplayFailure);
    return function restorePageAfterClosing() {
      video?.pause();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="player"
      aria-labelledby="video-title"
      aria-describedby="video-description"
      onClose={onClose}
      onClick={handleBackdropClick}
    >
      <div className="player-header">
        <h2 id="video-title">{film.title}</h2>
        <button
          type="button"
          aria-label="영상 닫기"
          onClick={closeDialog}
        >
          <X size={22} />
        </button>
      </div>
      <video
        ref={playerRef}
        src={film.src}
        poster={film.poster}
        controls
        playsInline
        preload="metadata"
      />
      <p id="video-description">{film.note}</p>
    </dialog>
  );
}
