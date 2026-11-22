import { useEffect } from "react";

export function useScrollReveal() {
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
}
