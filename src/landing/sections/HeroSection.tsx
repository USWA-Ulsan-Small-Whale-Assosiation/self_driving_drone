import { Play } from "lucide-react";
import { MotionMedia } from "../components/MotionMedia";
import { CONSOLE } from "../links";
import { STUDIO, STUDIO_FILM } from "../media";

export function HeroSection({ onVideo }: { onVideo: () => void }) {
  return (
    <section className="hero">
      <MotionMedia
        src={STUDIO_FILM}
        poster={STUDIO}
        label="드론 콘셉트 영상"
        className="hero-media"
      />
      <div className="hero-text">
        <p className="hero-eyebrow">USWA 드론 수색 프로젝트</p>
        <h1>AI 탐색 관제</h1>
        <p className="tagline">지도를 그리면, 수색이 시작됩니다</p>
        <div className="hero-buttons">
          <button type="button" className="pill white" onClick={onVideo}>
            동영상 시청 <Play size={13} fill="currentColor" />
          </button>
          <a className="pill gray" href={CONSOLE}>
            관제 화면 열기
          </a>
        </div>
      </div>
      <p className="media-note">
        AI 생성 콘셉트 이미지 · 실제 개발 기체와 다를 수 있습니다
      </p>
    </section>
  );
}
