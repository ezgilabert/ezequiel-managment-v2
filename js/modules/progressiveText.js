export function initProgressiveText() {
  const progressiveText = document.querySelector('.highlight-text');
  if (!progressiveText) return;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const words = progressiveText.textContent.trim().split(/\s+/);
  const textFragment = document.createDocumentFragment();

  words.forEach((word, wordIndex) => {
    if (wordIndex > 0) textFragment.append(' ');

    const wordEl = document.createElement('span');
    wordEl.className = 'highlight-word';
    for (const char of word) {
      const charEl = document.createElement('span');
      charEl.className = 'highlight-char';
      charEl.textContent = char;
      wordEl.append(charEl);
    }
    textFragment.append(wordEl);
  });

  progressiveText.replaceChildren(textFragment);

  const chars = progressiveText.querySelectorAll('.highlight-char');

  if (reduce) {
    chars.forEach(char => char.style.color = 'var(--ink)');
    return;
  }

  let tickingText = false;

  const updateProgressiveText = () => {
    const rect = progressiveText.getBoundingClientRect();
    const start = window.innerHeight * 0.9;
    const end = window.innerHeight * 0.2;

    let progress = (start - rect.top) / (start - end);
    progress = Math.max(0, Math.min(1, progress));
    progress = progress * progress * (3 - 2 * progress); // Smoothstep

    const filled = Math.floor(progress * chars.length);
    chars.forEach((char, i) => {
      char.style.color = i < filled ? 'var(--ink)' : 'var(--line-2)';
    });
  };

  window.addEventListener('scroll', () => {
    if (!tickingText) {
      window.requestAnimationFrame(() => {
        updateProgressiveText();
        tickingText = false;
      });
      tickingText = true;
    }
  }, { passive: true });

  updateProgressiveText();
}