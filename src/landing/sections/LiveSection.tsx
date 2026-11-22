import { useState } from "react";
import { Play } from "lucide-react";
import { MissionFeatures } from "../../FieldShowcase";
import { shots } from "../../shots";
import { Chapter } from "../components/Chapter";
import { SectionHeading } from "../components/SectionHeading";
import { handleTabKeyDown } from "../handleTabKeyDown";

const VIEWS = [
  {
    title: "통합 관제",
    text: "카메라 영상, 지도, 탐지 결과를 한 화면에서 확인합니다.",
    shot: shots.overview,
  },
  {
    title: "지도 중심 보기",
    text: "수색 범위와 기체 위치, 탐지 표식을 위성 지도에서 크게 확인합니다.",
    shot: shots.overviewMap,
  },
  {
    title: "비행 정보",
    text: "방향, 위치 기반 추정 속도, 경과 시간을 영상 위에서 확인합니다.",
    shot: shots.hud,
  },
  {
    title: "탐지 결과",
    text: "새로운 후보 사진을 최신순 또는 일치도순으로 확인합니다.",
    shot: shots.findings,
  },
];
export function LiveSection({ onVideo }: { onVideo: () => void }) {
  const [activeViewIndex, setActiveViewIndex] = useState(0);
  const activeView = VIEWS[activeViewIndex];

  return (
    <section className="chapter-section">
      <Chapter id="live" title="현장 영상과 수색 정보를 한눈에">
        <img
          className="chapter-image console-chapter"
          src={shots.overview.src}
          alt="USWA 통합 관제 화면 예시"
          loading="lazy"
        />
      </Chapter>
      <SectionHeading title="카메라, 지도, 탐지 결과를 자유롭게 전환">
        상황에 맞춰 필요한 화면을 크게 띄우고, 기체 상태와 새로운 탐지 결과를
        함께 확인합니다.
      </SectionHeading>
      <div className="frame reveal">
        <div
          className="media console-media"
          id="live-panel"
          role="tabpanel"
          aria-labelledby={`view-${activeViewIndex}`}
          tabIndex={0}
        >
          <img
            src={activeView.shot.src}
            alt={`${activeView.title} 화면 예시`}
            loading="lazy"
          />
        </div>
        <div className="pills" role="tablist" aria-label="관제 화면">
          {VIEWS.map((view, index) => (
            <button
              key={view.title}
              role="tab"
              id={`view-${index}`}
              aria-controls="live-panel"
              aria-selected={index === activeViewIndex}
              tabIndex={index === activeViewIndex ? 0 : -1}
              onClick={() => setActiveViewIndex(index)}
              onKeyDown={(event) =>
                handleTabKeyDown(event, index, VIEWS.length, setActiveViewIndex)
              }
            >
              {view.title}
            </button>
          ))}
        </div>
        <p className="tab-caption">{activeView.text}</p>
        <button type="button" className="video-text-link" onClick={onVideo}>
          관제 시연 영상 보기 <Play size={12} fill="currentColor" />
        </button>
      </div>
      <SectionHeading title="기체의 연결과 비행 상태를 계속 확인">
        기체 상태는 1초, 탐지 결과는 2초마다 갱신합니다. 연결이 끊기면 화면에
        알리고 제어 버튼을 잠급니다.
      </SectionHeading>
      <MissionFeatures />
    </section>
  );
}
