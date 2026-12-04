/**
 * Dependency-free confetti: absolutely positioned pieces animated with the Web
 * Animations API, cleaned up when they land. Respects reduced motion.
 */
export function burst(host: HTMLElement, options: { x?: number; y?: number; count?: number; spread?: number } = {}): void {
  if (typeof window === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const rect = host.getBoundingClientRect();
  const x = options.x ?? rect.width / 2;
  const y = options.y ?? rect.height / 2;
  const count = options.count ?? 36;
  const styles = getComputedStyle(host);
  const colors = ['--pop', '--fg', '--t0-bg', '--t1-bg', '--t2-bg', '--t3-bg', '--t4-bg']
    .map((v) => styles.getPropertyValue(v).trim())
    .filter(Boolean);
  const shapes = ['50%', '2px', '0'];

  for (let i = 0; i < count; i++) {
    const piece = document.createElement('i');
    const size = 6 + Math.random() * 8;
    piece.setAttribute('aria-hidden', 'true');
    piece.dataset['exportIgnore'] = '';
    Object.assign(piece.style, {
      position: 'absolute',
      left: `${x}px`,
      top: `${y}px`,
      width: `${size}px`,
      height: `${size * (Math.random() > 0.5 ? 1 : 0.45)}px`,
      background: colors[i % colors.length] || '#fff',
      borderRadius: shapes[i % shapes.length],
      pointerEvents: 'none',
      zIndex: '20',
    });
    host.appendChild(piece);
    const angle = (Math.random() - 0.5) * (options.spread ?? Math.PI * 1.2) - Math.PI / 2;
    const velocity = 140 + Math.random() * 220;
    const dx = Math.cos(angle) * velocity;
    const dy = Math.sin(angle) * velocity;
    piece
      .animate(
        [
          { transform: 'translate(-50%, -50%) rotate(0deg)', opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) rotate(${Math.random() * 540}deg)`, opacity: 1, offset: 0.55 },
          { transform: `translate(${dx * 1.3}px, ${dy + 380}px) rotate(${Math.random() * 900}deg)`, opacity: 0 },
        ],
        { duration: 1300 + Math.random() * 700, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' },
      )
      .finished.then(() => piece.remove(), () => piece.remove());
  }
}
