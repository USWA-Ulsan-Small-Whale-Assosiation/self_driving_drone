import { useRef, useState, type KeyboardEvent } from "react";
import { Menu, X } from "lucide-react";
import { CONSOLE, REPO } from "../links";
import { Logo } from "./Logo";

const LINKS = [
  { id: "search", title: "탐색 방법" },
  { id: "live", title: "실시간 관제" },
  { id: "ai", title: "AI 판별" },
  { id: "anywhere", title: "모바일" },
  { id: "uses", title: "활용 분야" },
  { id: "specs", title: "사양" },
];

export function Header() {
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
