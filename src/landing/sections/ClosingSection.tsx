import { CONSOLE, REPO } from "../links";
import { STUDIO } from "../media";

export function ClosingSection() {
  return (
    <section className="closing">
      <img src={STUDIO} alt="" loading="lazy" />
      <div>
        <h2>AI 탐색 관제</h2>
        <p>수색과 화재 현장 확인, 하나의 관제 화면에서.</p>
        <div className="hero-buttons">
          <a className="pill blue" href={CONSOLE}>
            관제 화면 열기
          </a>
          <a className="pill gray" href={REPO} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </div>
      </div>
    </section>
  );
}
