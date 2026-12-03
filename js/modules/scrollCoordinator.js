const scrollCallbacks = new Set();
let scrollFrame = 0;

function onScroll() {
  if (scrollFrame) return;

  scrollFrame = window.requestAnimationFrame(() => {
    scrollCallbacks.forEach(callback => callback());
    scrollFrame = 0;
  });
}

export function subscribeToScroll(callback) {
  if (typeof callback !== 'function') return () => {};

  scrollCallbacks.add(callback);
  if (scrollCallbacks.size === 1) {
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  callback();
  return () => {
    scrollCallbacks.delete(callback);
    if (scrollCallbacks.size === 0) {
      window.removeEventListener('scroll', onScroll);
      if (scrollFrame) {
        window.cancelAnimationFrame(scrollFrame);
        scrollFrame = 0;
      }
    }
  };
}
