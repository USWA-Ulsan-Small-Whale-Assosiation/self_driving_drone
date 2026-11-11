import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  Pause,
  Play,
  X,
} from "lucide-react";
import { shots, findings } from "./shots";
import { SPECS } from "./content";
import {
  FieldCapabilities,
  FieldConnection,
  FieldDevice,
  MissionFeatures,
} from "./FieldShowcase";
import "./App.css";

const REPO =
  "https://github.com/USWA-Ulsan-Small-Whale-Assosiation/self_driving_drone";
const CONSOLE = "/console/";
const STUDIO = "/media/drone-studio.png";
const FOREST = "/media/search-hero.png";
const COAST = "/media/search-coast.png";
const FIRE = "/media/fire-response.png";
const STUDIO_FILM = "/media/drone-studio-film.mp4";
const LINKS = [
  { id: "search", title: "탐색 방법" },
  { id: "live", title: "실시간 관제" },
  { id: "ai", title: "AI 판별" },
  { id: "anywhere", title: "모바일" },
  { id: "uses", title: "활용 분야" },
  { id: "specs", title: "사양" },
];

type Film = {
  src: string;
  poster: string;
  title: string;
  note: string;
};
const BRAND_FILM: Film = {
  src: STUDIO_FILM,
  poster: STUDIO,
  title: "AI 탐색 관제 소개 영상",
  note: "AI 생성 이미지에 카메라 움직임을 적용한 콘셉트 영상입니다. 실제 개발 기체의 모습이나 비행 영상이 아닙니다.",
};
const DEMO_FILM: Film = {
  src: "/video/console.mp4",
  poster: shots.overview.src,
  title: "관제 화면 시연",
  note: "개발 중 제작한 관제 시뮬레이션 영상입니다.",
};

export default function App() {
  const [film, setFilm] = useState<Film | null>(null);

  function openBrandFilm() {
    setFilm(BRAND_FILM);
  }

  function openDemoFilm() {
    setFilm(DEMO_FILM);
  }

  function closeFilm() {
    setFilm(null);
  }

  useEffect(() => {
    function revealVisibleElements(entries: IntersectionObserverEntry[]) {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      }
    }

    const observer = new IntersectionObserver(revealVisibleElements, {
      threshold: 0.06,
    });
    const elements = document.querySelectorAll(".reveal");
    for (const element of elements) {
      observer.observe(element);
    }

    return function stopObserving() {
      observer.disconnect();
    };
  }, []);
  return (
    <>
      <a className="skip-link" href="#main">
        본문으로 건너뛰기
      </a>
      <Header />
      <main id="main">
        <Hero onVideo={openBrandFilm} />
        <Intro />
        <Search />
        <Live onVideo={openDemoFilm} />
        <FieldConnection />
        <Ai />
        <Anywhere />
        <Uses />
        <FieldCapabilities />
        <Specs />
        <Closing />
      </main>
      <Footer />
      {film && <VideoModal film={film} onClose={closeFilm} />}
    </>
  );
}

function Logo() {
  return (
    <span className="logo">
      USWA<span>드론 수색 프로젝트</span>
    </span>
  );
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  function closeMenu() {
    setMenuOpen(false);
  }

  function toggleMenu() {
    setMenuOpen(!menuOpen);
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      closeMenu();
      menuButtonRef.current?.focus();
    }
  }

  return (
    <>
      <header className="global-nav">
        <a href="#" aria-label="USWA 처음으로">
          <Logo />
        </a>
        <nav aria-label="프로젝트 메뉴">
          <a href="#overview">프로젝트 소개</a>
          <a href="#search">탐색</a>
          <a href="#live">관제 시스템</a>
          <a href="#uses">활용 분야</a>
          <a href={`${REPO}#readme`} target="_blank" rel="noreferrer">
            개발 문서
          </a>
        </nav>
        <a
          href={REPO}
          target="_blank"
          rel="noreferrer"
          className="global-github"
        >
          GitHub
        </a>
        <a className="nav-button" href={CONSOLE}>
          관제 화면
        </a>
      </header>
      <div
        className="product-nav"
        onKeyDown={handleMenuKeyDown}
      >
        <a className="product-name" href="#">
          AI 탐색 관제
        </a>
        <nav
          className={menuOpen ? "product-links open" : "product-links"}
          id="product-links"
          aria-label="제품 메뉴"
        >
          {LINKS.map((link) => (
            <a
              href={`#${link.id}`}
              key={link.id}
              onClick={closeMenu}
            >
              {link.title}
            </a>
          ))}
        </nav>
        <button
          ref={menuButtonRef}
          className="menu-button"
          type="button"
          aria-expanded={menuOpen}
          aria-controls="product-links"
          aria-label={menuOpen ? "메뉴 닫기" : "메뉴 열기"}
          onClick={toggleMenu}
        >
          {menuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
        <a className="nav-button" href={CONSOLE}>
          관제 시작
        </a>
      </div>
    </>
  );
}

type MotionMediaProps = {
  src: string;
  poster: string;
  label: string;
  className?: string;
};

function prefersReducedMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function MotionMedia({
  src,
  poster,
  label,
  className = "",
}: MotionMediaProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [failed, setFailed] = useState(false);
  const [load, setLoad] = useState(false);
  const showVideo = load && !failed;

  function togglePlayback() {
    setPaused(!paused);
  }

  function handleVideoError() {
    setFailed(true);
  }

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");

    function updateMotionPreference() {
      setPaused(preference.matches);
    }

    preference.addEventListener("change", updateMotionPreference);
    return function stopWatchingPreference() {
      preference.removeEventListener("change", updateMotionPreference);
    };
  }, []);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    function loadNearbyVideo(entries: IntersectionObserverEntry[]) {
      const entry = entries[0];
      if (entry.isIntersecting) {
        setLoad(true);
        observer.disconnect();
      }
    }

    // 화면 가까이 왔을 때만 영상 파일을 불러옵니다.
    const observer = new IntersectionObserver(loadNearbyVideo, {
      rootMargin: "200px",
    });
    observer.observe(element);
    return function stopWatchingDistance() {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) {
      return;
    }
    let visible = false;
    let disposed = false;

    function handlePlaybackError(error: unknown) {
      const playbackWasInterrupted =
        error instanceof DOMException && error.name === "AbortError";
      if (!disposed && !playbackWasInterrupted) {
        setPaused(true);
      }
    }

    const updatePlayback = () => {
      if (paused || !visible || document.hidden) {
        element.pause();
      } else {
        void element.play().catch(handlePlaybackError);
      }
    };

    function updateVisibility(entries: IntersectionObserverEntry[]) {
      const entry = entries[0];
      visible = entry.isIntersecting;
      updatePlayback();
    }

    const observer = new IntersectionObserver(updateVisibility);
    observer.observe(element);
    document.addEventListener("visibilitychange", updatePlayback);
    // 화면을 떠나면 재생과 감시를 멈추고, 늦게 끝난 재생 요청도 무시합니다.
    return function stopPlayback() {
      disposed = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", updatePlayback);
      element.pause();
    };
  }, [paused, load, failed]);

  return (
    <div ref={containerRef} className={`motion-media ${className}`}>
      <img
        src={poster}
        alt={label}
        loading={className === "hero-media" ? "eager" : "lazy"}
        fetchPriority={className === "hero-media" ? "high" : "auto"}
      />
      {showVideo && (
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          onError={handleVideoError}
        />
      )}
      {showVideo && (
        <button
          className="motion-button"
          type="button"
          aria-label={paused ? `${label} 재생` : `${label} 일시 정지`}
          onClick={togglePlayback}
        >
          {paused ? (
            <Play size={13} fill="currentColor" />
          ) : (
            <Pause size={13} fill="currentColor" />
          )}
        </button>
      )}
    </div>
  );
}

type VideoSectionProps = {
  onVideo: () => void;
};

function Hero({ onVideo }: VideoSectionProps) {
  return (
    <section className="hero">
      <MotionMedia
        src={STUDIO_FILM}
        poster={STUDIO}
        label="드론 콘셉트 영상"
        className="hero-media"
      />
      <div className="hero-text">
        <p className="hero-eyebrow">USWA 드론 수색 프로젝트</p>
        <h1>AI 탐색 관제</h1>
        <p className="tagline">지도를 그리면, 수색이 시작됩니다</p>
        <div className="hero-buttons">
          <button type="button" className="pill white" onClick={onVideo}>
            동영상 시청 <Play size={13} fill="currentColor" />
          </button>
          <a className="pill gray" href={CONSOLE}>
            관제 화면 열기
          </a>
        </div>
      </div>
      <p className="media-note">
        AI 생성 콘셉트 이미지 · 실제 개발 기체와 다를 수 있습니다
      </p>
    </section>
  );
}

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
function Intro() {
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

type ChapterProps = {
  id: string;
  title: string;
  children: ReactNode;
  note?: string;
};

function Chapter({ id, title, children, note }: ChapterProps) {
  return (
    <div className="chapter reveal" id={id}>
      <div className="chapter-media">{children}</div>
      <div className="chapter-shade" />
      <h2>{title}</h2>
      {note && <p className="chapter-note">{note}</p>}
    </div>
  );
}
type HeadProps = {
  title: string;
  children?: ReactNode;
};

function Head({ title, children }: HeadProps) {
  return (
    <div className="head reveal">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}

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
function Search() {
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
      <Head title="대상 등록부터 결과 확인까지, 네 단계">
        대상을 알리고, 범위를 지정하고, 탐색을 시작합니다. 수색에 필요한 과정을
        하나의 화면에서 이어갑니다.
      </Head>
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

function handleTabKeyDown(
  event: KeyboardEvent<HTMLButtonElement>,
  index: number,
  tabCount: number,
  selectTab: (index: number) => void,
) {
  let nextIndex: number;

  if (event.key === "ArrowRight") {
    nextIndex = (index + 1) % tabCount;
  } else if (event.key === "ArrowLeft") {
    nextIndex = (index + tabCount - 1) % tabCount;
  } else if (event.key === "Home") {
    nextIndex = 0;
  } else if (event.key === "End") {
    nextIndex = tabCount - 1;
  } else {
    return;
  }

  event.preventDefault();
  selectTab(nextIndex);
  const buttons =
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
      "button",
    );
  buttons?.[nextIndex]?.focus();
}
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
function Live({ onVideo }: VideoSectionProps) {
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
      <Head title="카메라, 지도, 탐지 결과를 자유롭게 전환">
        상황에 맞춰 필요한 화면을 크게 띄우고, 기체 상태와 새로운 탐지 결과를
        함께 확인합니다.
      </Head>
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
      <Head title="기체의 연결과 비행 상태를 계속 확인">
        기체 상태는 1초, 탐지 결과는 2초마다 갱신합니다. 연결이 끊기면 화면에
        알리고 제어 버튼을 잠급니다.
      </Head>
      <MissionFeatures />
    </section>
  );
}

function Ai() {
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
      <Head title="필요한 사진을 먼저 확인할 수 있도록">
        찾는 사람의 설명과 사진을 기준으로 후보를 확인합니다. 아래 사진과
        일치도는 개발 중 수집한 예시입니다.
      </Head>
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
      <Head title="대상 정보에서 발견 위치까지 연결" />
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

function Anywhere() {
  return (
    <section className="chapter-section">
      <Chapter
        id="anywhere"
        title="현장에서도 이어지는 관제"
        note="AI 생성 기기 목업 · 웹 관제 사용 예시"
      >
        <FieldDevice />
      </Chapter>
      <Head title="별도 앱 설치 없이, 현장에서도 바로">
        휴대폰 화면에 맞춰 카메라와 지도, 탐지 결과를 배치합니다. 탐색 중지
        버튼은 화면 아래에서 언제든 사용할 수 있습니다.
      </Head>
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

function Uses() {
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
      <Head title="활용 시나리오">
        실종자 수색부터 화재 현장 확인까지. 드론 영상과 위치 정보를 함께 보며
        현장의 상황을 파악합니다.
      </Head>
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

function Specs() {
  return (
    <section className="specs-section" id="specs">
      <Head title="프로젝트 사양" />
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
function Closing() {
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
function Footer() {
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

type VideoModalProps = {
  film: Film;
  onClose: () => void;
};

function VideoModal({ film, onClose }: VideoModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const playerRef = useRef<HTMLVideoElement>(null);

  function closeDialog() {
    dialogRef.current?.close();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) {
      closeDialog();
    }
  }

  useEffect(() => {
    const video = playerRef.current;
    const previousOverflow = document.body.style.overflow;
    dialogRef.current?.showModal();
    document.body.style.overflow = "hidden";

    function handleAutoplayFailure() {
      // 자동 재생이 막혀도 영상의 재생 버튼은 계속 사용할 수 있습니다.
    }

    void video?.play().catch(handleAutoplayFailure);
    return function restorePageAfterClosing() {
      video?.pause();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="player"
      aria-labelledby="video-title"
      aria-describedby="video-description"
      onClose={onClose}
      onClick={handleBackdropClick}
    >
      <div className="player-header">
        <h2 id="video-title">{film.title}</h2>
        <button
          type="button"
          aria-label="영상 닫기"
          onClick={closeDialog}
        >
          <X size={22} />
        </button>
      </div>
      <video
        ref={playerRef}
        src={film.src}
        poster={film.poster}
        controls
        playsInline
        preload="metadata"
      />
      <p id="video-description">{film.note}</p>
    </dialog>
  );
}
