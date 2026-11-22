import { REPO } from "../links";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="footer">
      <div className="frame">
        <div className="footer-links">
          <div>
            <a href="#" aria-label="USWA 처음으로">
              <Logo />
            </a>
            <p>Ulsan Small Whale Association</p>
          </div>
          <div>
            <strong>프로젝트</strong>
            <a href="#search">탐색 방법</a>
            <a href="#live">실시간 관제</a>
            <a href="#ai">AI 판별</a>
          </div>
          <div>
            <strong>자료</strong>
            <a href="#specs">사양</a>
            <a href={REPO} target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a href={`${REPO}#readme`} target="_blank" rel="noreferrer">
              개발 문서
            </a>
          </div>
        </div>
        <div className="footer-notes">
          <p>
            드론·현장·지형·태블릿 이미지는 AI 생성 콘셉트입니다. 실제 개발
            기체의 사양이나 수색 실적을 나타내지 않습니다. 소개 영상은 생성
            이미지에 움직임을 적용해 제작했으며, 관제 화면과 탐지 일치도는 개발
            예시입니다.
          </p>
          <p>
            지도 화면: © Esri, Maxar, Earthstar Geographics · © OpenStreetMap
            contributors
          </p>
          <p>© {new Date().getFullYear()} USWA</p>
        </div>
      </div>
    </footer>
  );
}
