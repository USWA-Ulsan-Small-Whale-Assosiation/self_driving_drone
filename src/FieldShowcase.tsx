import { useState, type ReactNode } from "react";
import {
  ChevronDown,
  Drone,
  MapPin,
  Monitor,
  ScanSearch,
  Server,
  ShieldCheck,
  Smartphone,
  SquareDashedMousePointer,
  Video,
} from "lucide-react";
import { shots } from "./shots";
import "./FieldShowcase.css";

type ExpandableFeatureProps = {
  id: string;
  title: ReactNode;
  className?: string;
  children: ReactNode;
  details: ReactNode;
};

function ExpandableFeature({
  id,
  title,
  className = "",
  children,
  details,
}: ExpandableFeatureProps) {
  const [expanded, setExpanded] = useState(false);
  let featureName = "관제 화면";
  if (id === "connection") {
    featureName = "연결 구조";
  } else if (id === "area") {
    featureName = "수색 범위";
  }

  let actionName = "펼치기";
  if (expanded) {
    actionName = "접기";
  }
  const expandLabel = `${featureName} 설명 ${actionName}`;

  function toggleExpanded() {
    setExpanded(!expanded);
  }

  return (
    <article className={`showcase-card ${className}`}>
      <div className="showcase-visual">
        <h3 id={`${id}-heading`}>{title}</h3>
        {children}
        <button
          className="showcase-expand"
          type="button"
          aria-label={expandLabel}
          aria-expanded={expanded}
          aria-controls={`${id}-detail`}
          onClick={toggleExpanded}
        >
          <ChevronDown size={23} aria-hidden="true" />
        </button>
      </div>
      <div
        className="showcase-detail"
        id={`${id}-detail`}
        hidden={!expanded}
        role="region"
        aria-labelledby={`${id}-heading`}
      >
        {details}
      </div>
    </article>
  );
}

export function FieldConnection() {
  return (
    <section className="connection-section reveal" id="connection">
      <div className="showcase-width">
        <ExpandableFeature
          id="connection"
          className="terrain-card"
          title={
            <>
              현장의 영상과 위치,
              <br />
              관제 화면으로 연결
            </>
          }
          details={
            <>
              <p>
                드론의 영상과 위치 정보를 서버로 모으고, 웹 관제 화면에서
                확인합니다. 운영자가 설정한 대상 정보와 수색 범위, 탐색
                시작·중지 요청도 같은 흐름으로 전달합니다.
              </p>
              <a href="#specs">
                연결 사양 확인 <ChevronDown size={14} aria-hidden="true" />
              </a>
            </>
          }
        >
          <img
            className="terrain-image"
            src="/media/field-terrain.png"
            alt="어두운 산악 지형을 입체적으로 표현한 콘셉트 이미지"
            loading="lazy"
            width="1672"
            height="941"
          />
          <div
            className="connection-diagram"
            role="img"
            aria-label="드론과 카메라가 관제 서버에 연결되고, 서버를 통해 PC와 모바일에서 현장 정보를 확인하는 개념도"
          >
            <svg
              className="connection-lines"
              viewBox="0 0 1000 560"
              preserveAspectRatio="none"
              fill="none"
              aria-hidden="true"
            >
              <path className="line-blue" d="M740 158 L640 330" />
              <path
                className="line-green"
                d="M640 330 L420 438 M640 330 L850 438"
              />
            </svg>
            <div className="connection-node drone-node">
              <Drone />
              <span>드론·카메라</span>
            </div>
            <div className="connection-node server-node">
              <Server />
              <span>관제 서버</span>
            </div>
            <div className="connection-node desktop-node">
              <Monitor />
              <span>PC 관제</span>
            </div>
            <div className="connection-node phone-node">
              <Smartphone />
              <span>모바일 관제</span>
            </div>
          </div>
          <p className="showcase-footnote">AI 생성 지형 · 데이터 연결 개념도</p>
        </ExpandableFeature>
      </div>
    </section>
  );
}

export function FieldDevice() {
  return (
    <div className="field-device-scene">
      <div className="field-tablet">
        <img
          className="tablet-hardware"
          src="/media/field-tablet.png"
          alt="현장용 태블릿의 웹 관제 사용 콘셉트"
          width="1672"
          height="941"
          loading="lazy"
        />
        <div className="tablet-display">
          <img
            src={shots.overview.src}
            alt="태블릿에서 보는 USWA 통합 관제 화면 예시"
            loading="lazy"
          />
        </div>
      </div>
      <div className="field-phone">
        <span aria-hidden="true" />
        <img
          src={shots.mobileVideo.src}
          alt="휴대폰에서 보는 관제 화면 예시"
          loading="lazy"
        />
      </div>
    </div>
  );
}

export function MissionFeatures() {
  return (
    <div className="showcase-width mission-features reveal">
      <ExpandableFeature
        id="area"
        title={
          <>
            지도 위에 그리는
            <br />
            우리의 수색 범위
          </>
        }
        className="area-card"
        details={
          <p>
            지도에 지점을 찍거나 직접 그려 수색 범위를 정합니다. 기체의 현재
            위치와 이동 궤적을 함께 보며 현장 상황을 확인합니다.
          </p>
        }
      >
        <div className="map-screen">
          <img
            src={shots.map.src}
            alt="수색 범위와 기체 위치가 표시된 실제 지도 화면 예시"
            loading="lazy"
          />
        </div>
      </ExpandableFeature>
      <ExpandableFeature
        id="workspace"
        title={
          <>
            영상·지도·탐지 결과,
            <br />한 화면에서 판단
          </>
        }
        className="workspace-card"
        details={
          <p>
            영상과 지도, 탐지 결과 중 필요한 화면을 크게 확인합니다. 후보 사진은
            최신순·일치도순으로 정렬하고, 촬영 위치를 지도에서 확인할 수
            있습니다.
          </p>
        }
      >
        <div className="layered-screens">
          <img
            className="layer-map"
            src={shots.map.src}
            alt=""
            loading="lazy"
          />
          <img
            className="layer-camera"
            src={shots.hud.src}
            alt="카메라와 지도, 탐지 결과를 함께 보여 주는 관제 화면 구성"
            loading="lazy"
          />
          <img
            className="layer-findings"
            src={shots.findings.src}
            alt=""
            loading="lazy"
          />
        </div>
      </ExpandableFeature>
    </div>
  );
}

const CAPABILITIES = [
  {
    icon: Video,
    title: "현장 영상 확인",
    text: "드론 카메라로 수색·화재 현장과 주변 상황을 살펴봅니다.",
  },
  {
    icon: SquareDashedMousePointer,
    title: "지도 위 범위 설정",
    text: "지점을 찍거나 직접 그려 수색할 구역을 지정합니다.",
  },
  {
    icon: MapPin,
    title: "위치와 이동 궤적",
    text: "기체의 현재 위치와 지나온 경로를 지도에서 확인합니다.",
  },
  {
    icon: ScanSearch,
    title: "AI 후보 검토",
    text: "찾는 대상의 특징과 후보 사진의 일치도를 함께 확인합니다.",
  },
  {
    icon: ShieldCheck,
    title: "연결 확인과 탐색 제어",
    text: "서버·기체 연결을 확인하고 탐색 시작과 중지를 요청합니다.",
  },
  {
    icon: Smartphone,
    title: "화면에 맞춘 관제",
    text: "PC·태블릿·휴대폰에서 필요한 관제 화면을 확인합니다.",
  },
];

export function FieldCapabilities() {
  return (
    <section
      className="capabilities-section showcase-width reveal"
      id="capabilities"
      aria-labelledby="capabilities-title"
    >
      <h2 id="capabilities-title">현장 관제에 필요한 기능을 한곳에</h2>
      <p className="capabilities-intro">
        수색 준비부터 현장 확인까지, 운영자의 판단을 돕는 여섯 가지 기능.
      </p>
      <div className="capability-grid">
        {CAPABILITIES.map((capability) => {
          const Icon = capability.icon;

          return (
            <article key={capability.title}>
              <Icon size={56} strokeWidth={1.25} aria-hidden="true" />
              <h3>{capability.title}</h3>
              <p>{capability.text}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
