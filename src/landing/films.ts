import { shots } from "../shots";
import { STUDIO, STUDIO_FILM } from "./media";

export type Film = {
  src: string;
  poster: string;
  title: string;
  note: string;
};
export const BRAND_FILM: Film = {
  src: STUDIO_FILM,
  poster: STUDIO,
  title: "AI 탐색 관제 소개 영상",
  note: "AI 생성 이미지에 카메라 움직임을 적용한 콘셉트 영상입니다. 실제 개발 기체의 모습이나 비행 영상이 아닙니다.",
};
export const DEMO_FILM: Film = {
  src: "/video/console.mp4",
  poster: shots.overview.src,
  title: "관제 화면 시연",
  note: "개발 중 제작한 관제 시뮬레이션 영상입니다.",
};
