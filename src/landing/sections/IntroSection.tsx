import { ChevronDown } from "lucide-react";
import { shots } from "../../shots";
import { FIRE, FOREST, STUDIO } from "../media";

const TILES = [
  {
    id: "search",
    title: "범위 설정부터 탐색 시작까지",
    src: FOREST,
    name: "search-tile",
  },
  {
    id: "live",
    title: "실시간 영상과 비행 정보",
    src: shots.hud.src,
    name: "live-tile",
  },
  {
    id: "ai",
    title: "AI가 고른 사진을\n일치도와 함께",
    src: STUDIO,
    name: "ai-tile",
  },
  {
    id: "live",
    title: "카메라와 지도, 하나의 관제 화면",
    src: shots.overview.src,
    name: "console-tile",
  },
  {
    id: "uses",
    title: "수색부터 화재 현장 확인까지",
    src: FIRE,
    name: "field-tile",
  },
  {
    id: "anywhere",
    title: "휴대폰에서도 같은 주소로",
    src: shots.mobileVideo.src,
    name: "mobile-tile",
  },
];

export function IntroSection() {
  return (
    <section className="intro" id="overview">
      <p className="intro-text reveal">
        AI 탐색 관제는 수색 대상과 범위를 설정하고, 드론의 카메라 영상과 탐지
        결과를 함께 확인하는 웹 관제 시스템입니다. 찾는 사람의 설명이나 사진을
        등록하면 AI가 비슷한 후보를 골라 보여줍니다. 실종자 수색은 물론 화재
        현장의 상황과 주변 위치를 확인하는 데 활용할 수 있습니다. PC와
        휴대폰에서 접속하며, 최종 판단은 운영자가 수행합니다.
      </p>
      <div className="feature-grid reveal">
        {TILES.map((tile) => (
          <a
            className={`feature-tile ${tile.name}`}
            href={`#${tile.id}`}
            key={tile.name}
          >
            <img src={tile.src} alt="" loading="lazy" />
            <span className="tile-shade" />
            <h2>{tile.title}</h2>
            <span className="tile-arrow">
              <ChevronDown size={17} />
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}
