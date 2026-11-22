import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { shots } from "../../shots";
import { Chapter } from "../components/Chapter";
import { MotionMedia } from "../components/MotionMedia";
import { SectionHeading } from "../components/SectionHeading";
import { FOREST } from "../media";

const STEPS = [
  {
    title: "찾을 대상 등록",
    text: "찾는 사람의 옷차림과 특징을 입력하거나, 사진을 등록합니다.",
    shot: shots.chat,
  },
  {
    title: "수색 범위 설정",
    text: "지도 위에 지점을 찍거나 직접 그려 수색할 영역을 지정합니다.",
    shot: shots.map,
  },
  {
    title: "탐색 시작",
    text: "대상 정보, 수색 범위, 기체 연결을 확인하고 탐색을 시작합니다.",
    shot: shots.hud,
  },
  {
    title: "후보 사진 확인",
    text: "AI가 고른 사진의 일치도와 촬영 위치를 확인합니다.",
    shot: shots.findings,
  },
];
export function SearchSection() {
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const activeStep = STEPS[activeStepIndex];

  function goToStep(index: number) {
    const nextStepIndex = (index + STEPS.length) % STEPS.length;
    setActiveStepIndex(nextStepIndex);
  }

  function showPreviousStep() {
    goToStep(activeStepIndex - 1);
  }

  function showNextStep() {
    goToStep(activeStepIndex + 1);
  }

  return (
    <section className="chapter-section">
      <Chapter
        id="search"
        title="범위만 그리면, 탐색 준비 완료"
        note="AI 생성 콘셉트 영상"
      >
        <MotionMedia
          src="/media/search-film.mp4"
          poster={FOREST}
          label="수색 현장 콘셉트 영상"
        />
      </Chapter>
      <SectionHeading title="대상 등록부터 결과 확인까지, 네 단계">
        대상을 알리고, 범위를 지정하고, 탐색을 시작합니다. 수색에 필요한 과정을
        하나의 화면에서 이어갑니다.
      </SectionHeading>
      <div
        className="carousel reveal"
        role="region"
        aria-roledescription="캐러셀"
        aria-label="탐색 과정"
      >
        <div className="carousel-window">
          <div
            className="carousel-track"
            style={{
              transform: `translateX(calc(-${activeStepIndex} * (var(--slide-width) + 16px)))`,
            }}
          >
            {STEPS.map((step, index) => (
              <div
                key={step.title}
                className="carousel-slide"
                aria-hidden={activeStepIndex !== index}
              >
                <img
                  src={step.shot.src}
                  alt={`${step.title} 화면 예시`}
                  loading="lazy"
                />
                <span className="screen-note">관제 화면 예시</span>
              </div>
            ))}
          </div>
        </div>
        <div className="carousel-footer frame">
          <div className="carousel-controls">
            <div className="carousel-dots">
              {STEPS.map((step, index) => (
                <button
                  key={step.title}
                  type="button"
                  onClick={() => goToStep(index)}
                  aria-label={`${index + 1}. ${step.title}`}
                  aria-current={activeStepIndex === index ? "step" : undefined}
                />
              ))}
            </div>
            <div className="carousel-arrows">
              <button
                type="button"
                onClick={showPreviousStep}
                aria-label="이전 단계"
              >
                <ChevronLeft size={19} />
              </button>
              <button
                type="button"
                onClick={showNextStep}
                aria-label="다음 단계"
              >
                <ChevronRight size={19} />
              </button>
            </div>
          </div>
          <div className="carousel-caption" aria-live="polite">
            <h4>{activeStep.title}</h4>
            <p>{activeStep.text}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
