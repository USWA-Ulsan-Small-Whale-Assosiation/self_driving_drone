import { useState } from "react";
import { shots } from "../../shots";
import { SectionHeading } from "../components/SectionHeading";
import { handleTabKeyDown } from "../handleTabKeyDown";
import { COAST, FIRE, FOREST } from "../media";

export function UsesSection() {
  const [activeUseIndex, setActiveUseIndex] = useState(1);
  const uses = [
    {
      title: "산림·등산로 수색",
      text: "마지막으로 확인한 위치 주변의 숲과 등산로를 수색 범위로 지정합니다.",
      image: FOREST,
      note: "AI 생성 콘셉트 이미지",
    },
    {
      title: "화재 현장 확인",
      text: "드론 카메라로 화재 현장과 주변 상황을 살피고, 지도에서 위치와 접근 경로를 확인합니다. 현장 정보를 관제 화면에 모아 대응 판단을 돕습니다.",
      image: FIRE,
      note: "AI 생성 활용 예시 · 실제 화재 현장 아님",
    },
    {
      title: "해안·수변 순찰",
      text: "지상에서 한눈에 살피기 어려운 해안과 강변의 정보를 확인합니다.",
      image: COAST,
      note: "AI 생성 콘셉트 이미지",
    },
    {
      title: "생활권 실종자 수색",
      text: "공원과 산책로 등 생활권에서 대상의 특징과 촬영 위치를 함께 살펴봅니다.",
      image: shots.overviewMap.src,
      note: "관제 화면 예시",
    },
  ];
  const activeUse = uses[activeUseIndex];

  return (
    <section className="uses-section" id="uses">
      <SectionHeading title="활용 시나리오">
        실종자 수색부터 화재 현장 확인까지. 드론 영상과 위치 정보를 함께 보며
        현장의 상황을 파악합니다.
      </SectionHeading>
      <div className="frame reveal">
        <div
          className="scenario-media"
          role="tabpanel"
          id="use-panel"
          aria-labelledby={`use-${activeUseIndex}`}
          tabIndex={0}
        >
          <img
            src={activeUse.image}
            alt={`${activeUse.title} 활용 콘셉트`}
            loading="lazy"
          />
          <div>
            <h4>{activeUse.title}</h4>
            <p>{activeUse.text}</p>
          </div>
          <span>{activeUse.note}</span>
        </div>
        <div className="pills" role="tablist" aria-label="활용 분야">
          {uses.map((item, index) => (
            <button
              key={item.title}
              id={`use-${index}`}
              role="tab"
              aria-selected={index === activeUseIndex}
              aria-controls="use-panel"
              tabIndex={index === activeUseIndex ? 0 : -1}
              onClick={() => setActiveUseIndex(index)}
              onKeyDown={(event) =>
                handleTabKeyDown(event, index, uses.length, setActiveUseIndex)
              }
            >
              {item.title}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
