// 動態載入外部函式庫（MapLibre / Cesium / Babylon 只在需要時下載，降低首頁負擔）
const cache = new Map();

export function loadScript(src) {
  if (cache.has(src)) return cache.get(src);
  const p = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`無法載入 ${src}`));
    document.head.append(s);
  });
  cache.set(src, p);
  return p;
}

export function loadCss(href) {
  if (cache.has(href)) return cache.get(href);
  const p = new Promise((resolve) => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    l.onload = () => resolve();
    l.onerror = () => resolve();
    document.head.append(l);
  });
  cache.set(href, p);
  return p;
}

// 元素進入畫面時才執行（例如初始化重量級 3D 模組）
export function whenVisible(el, fn, rootMargin = '200px') {
  if (!el) return;
  if (!('IntersectionObserver' in window)) {
    fn();
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        fn();
      }
    },
    { rootMargin }
  );
  io.observe(el);
}
