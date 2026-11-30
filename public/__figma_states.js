const fsState = new URLSearchParams(location.search).get('figma-state');
if (fsState) {
  localStorage.setItem('theme', fsState === 'console-light' ? 'light' : 'dark');
  localStorage.setItem('console-layout', fsState === 'console-log' ? 'map-main' : 'video-main');
  document.documentElement.dataset.theme = fsState === 'console-light' ? 'light' : 'dark';
  const clickText = text => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === text)?.click();
  setTimeout(() => {
    if (fsState === 'console-target') document.querySelector('#tab-target')?.click();
    if (fsState === 'console-log') document.querySelector('#tab-log')?.click();
    if (fsState === 'console-inspector') document.querySelector('[aria-label="기체 및 임무 패널"]')?.click();
    if (fsState === 'console-detail') document.querySelector('button[aria-label$="상세 보기"]')?.click();
    if (fsState === 'console-menu' || fsState === 'console-shortcuts') {
      document.querySelector('button[aria-label="메뉴"]')?.click();
      if (fsState === 'console-shortcuts') setTimeout(() => clickText('단축키 보기'), 200);
    }
    if (fsState === 'console-confirm') {
      document.querySelector('button.stop-btn')?.click();
      setTimeout(() => clickText('이 범위로 다시 탐색'), 2500);
    }
  }, 1400);
}
const landingVariant = Number(new URLSearchParams(location.search).get('figma-variant'));
if (landingVariant) setTimeout(() => {
  document.querySelectorAll('.carousel button')[landingVariant - 1]?.click();
  document.querySelector('#view-' + ((landingVariant - 1) % 4))?.click();
  document.querySelector('#ai-control-' + ((landingVariant - 1) % 3))?.click();
  document.querySelector('#use-' + ([0,2,3][landingVariant-1]))?.click();
  document.querySelectorAll('button[aria-expanded="false"][aria-label$="설명 펼치기"]').forEach(b=>b.click());
}, 1200);
