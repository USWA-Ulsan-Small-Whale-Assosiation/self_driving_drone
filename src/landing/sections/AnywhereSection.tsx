import { FieldDevice } from "../../FieldShowcase";
import { Chapter } from "../components/Chapter";
import { SectionHeading } from "../components/SectionHeading";

export function AnywhereSection() {
  return (
    <section className="chapter-section">
      <Chapter
        id="anywhere"
        title="현장에서도 이어지는 관제"
        note="AI 생성 기기 목업 · 웹 관제 사용 예시"
      >
        <FieldDevice />
      </Chapter>
      <SectionHeading title="별도 앱 설치 없이, 현장에서도 바로">
        휴대폰 화면에 맞춰 카메라와 지도, 탐지 결과를 배치합니다. 탐색 중지
        버튼은 화면 아래에서 언제든 사용할 수 있습니다.
      </SectionHeading>
      <div className="frame mobile-features reveal">
        <div>
          <h4>카메라와 비행 정보</h4>
          <p>작은 화면에서도 기체 영상과 현재 상태를 확인합니다.</p>
        </div>
        <div>
          <h4>탐지 결과와 위치</h4>
          <p>사진을 크게 열어 살펴보고, 촬영한 위치를 확인합니다.</p>
        </div>
      </div>
    </section>
  );
}
