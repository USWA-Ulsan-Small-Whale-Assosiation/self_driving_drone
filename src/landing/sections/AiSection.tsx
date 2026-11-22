import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { findings, shots } from "../../shots";
import { Chapter } from "../components/Chapter";
import { SectionHeading } from "../components/SectionHeading";

export function AiSection() {
  const [activeDetailIndex, setActiveDetailIndex] = useState(0);
  const sortedFindings = [...findings];
  sortedFindings.sort((firstPhoto, secondPhoto) => {
    return secondPhoto.score - firstPhoto.score;
  });
  const candidates = sortedFindings.slice(0, 4);
  const wallPhotos = findings.slice(0, 12);
  const details = [
    {
      title: "글과 사진으로 수색 대상 설정",
      text: "상의와 하의의 색, 모자와 가방 등 찾는 사람의 특징을 입력하거나 참고 사진을 등록합니다.",
      shot: shots.chat,
    },
    {
      title: "일치도와 함께 후보 확인",
      text: "AI가 고른 후보 사진을 일치도와 함께 확인하고 최신순·일치도순으로 정렬합니다. 일치도는 식별 정확도를 의미하지 않습니다.",
      shot: shots.findings,
    },
    {
      title: "촬영 위치를 지도에서 확인",
      text: "각 사진의 ‘지도에서 보기’로 촬영 위치를 확인합니다. 최종 확인과 다음 판단은 운영자가 수행합니다.",
      shot: shots.overviewMap,
    },
  ];
  const activeDetail = details[activeDetailIndex];

  return (
    <section className="chapter-section">
      <Chapter id="ai" title="AI가 후보를 고르고, 운영자가 확인">
        <div className="candidate-wall">
          {wallPhotos.map((photo) => (
            <img src={photo.src} alt="" key={photo.src} loading="lazy" />
          ))}
        </div>
      </Chapter>
      <SectionHeading title="필요한 사진을 먼저 확인할 수 있도록">
        찾는 사람의 설명과 사진을 기준으로 후보를 확인합니다. 아래 사진과
        일치도는 개발 중 수집한 예시입니다.
      </SectionHeading>
      <div className="frame candidate-grid reveal">
        {candidates.map((photo, index) => (
          <figure key={photo.src}>
            <img
              src={photo.src}
              alt={`탐지 후보 예시 ${index + 1}`}
              loading="lazy"
            />
            <figcaption>
              <span>후보 사진 {index + 1}</span>
              <strong>일치도 {photo.score}%</strong>
            </figcaption>
          </figure>
        ))}
      </div>
      <SectionHeading title="대상 정보에서 발견 위치까지 연결" />
      <div className="frame detail-split reveal">
        <div className="accordion">
          {details.map((item, index) => (
            <div className="accordion-item" key={item.title}>
              <button
                type="button"
                id={`ai-control-${index}`}
                aria-expanded={activeDetailIndex === index}
                aria-controls={`ai-detail-${index}`}
                onClick={() => setActiveDetailIndex(index)}
              >
                {item.title}
                <ChevronDown size={18} />
              </button>
              <div
                hidden={activeDetailIndex !== index}
                id={`ai-detail-${index}`}
                role="region"
                aria-labelledby={`ai-control-${index}`}
              >
                <p>{item.text}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="detail-image">
          <img
            src={activeDetail.shot.src}
            alt={`${activeDetail.title} 화면 예시`}
            loading="lazy"
          />
        </div>
      </div>
    </section>
  );
}
