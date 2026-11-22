import { ChevronRight } from "lucide-react";
import { SPECS } from "../../content";
import { SectionHeading } from "../components/SectionHeading";
import { REPO } from "../links";

export function SpecsSection() {
  return (
    <section className="specs-section" id="specs">
      <SectionHeading title="프로젝트 사양" />
      <div className="frame">
        <dl className="specs">
          {SPECS.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="spec-note">
          실제 관제 기능에는 백엔드와 기체 연결이 필요합니다. 실행과 연결 설정은
          프로젝트 문서를 참고하세요.
        </p>
        <a
          className="plain-link"
          href={`${REPO}#readme`}
          target="_blank"
          rel="noreferrer"
        >
          프로젝트 문서 <ChevronRight size={14} />
        </a>
      </div>
    </section>
  );
}
