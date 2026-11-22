import type { KeyboardEvent } from "react";

export function handleTabKeyDown(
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
