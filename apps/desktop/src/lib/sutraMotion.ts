/**
 * SUTRA Tactile Motion Engine — ported directly from Shiori Focus Sanctuary's `js/motion.js`.
 * Provides locked-60fps GPU-only Svelte 5 `{@attach}` attachment factories:
 * - `magnetic(strength)`: subtle cursor attraction with damped spring release
 * - `velocityTilt(maxDeg)`: pointer-velocity-driven 3D spring tilt for books & gallery cards
 * - `triggerSquash(el)`: crisp squash-and-stretch stamp impression spring
 */

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Magnetic button hover pull (`{@attach magnetic(0.22)}`). */
export function magnetic(strength = 0.22) {
  return (node: HTMLElement) => {
    if (prefersReducedMotion()) return;

    const onMove = (e: PointerEvent) => {
      if ((node as HTMLButtonElement).disabled) {
        node.style.transform = '';
        return;
      }
      const rect = node.getBoundingClientRect();
      const relX = e.clientX - (rect.left + rect.width * 0.5);
      const relY = e.clientY - (rect.top + rect.height * 0.5);
      const tx = Math.max(-7, Math.min(7, relX * strength));
      const ty = Math.max(-5, Math.min(5, relY * strength));
      node.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`;
    };

    const reset = () => {
      node.style.transform = '';
    };

    node.addEventListener('pointermove', onMove, { passive: true });
    node.addEventListener('pointerleave', reset, { passive: true });
    node.addEventListener('pointercancel', reset, { passive: true });

    return () => {
      node.removeEventListener('pointermove', onMove);
      node.removeEventListener('pointerleave', reset);
      node.removeEventListener('pointercancel', reset);
    };
  };
}

/** Pointer-velocity 3D spring tilt (`{@attach velocityTilt(6)}`). */
export function velocityTilt(maxDeg = 6) {
  return (node: HTMLElement) => {
    if (prefersReducedMotion()) return;

    let lastX = 0;
    let lastY = 0;
    let lastT = 0;
    let targetRX = 0;
    let targetRY = 0;
    let curRX = 0;
    let curRY = 0;
    let rafId = 0;

    function animate() {
      targetRX *= 0.86;
      targetRY *= 0.86;
      curRX += (targetRX - curRX) * 0.22;
      curRY += (targetRY - curRY) * 0.22;

      if (
        Math.abs(curRX) < 0.03 &&
        Math.abs(curRY) < 0.03 &&
        Math.abs(targetRX) < 0.03 &&
        Math.abs(targetRY) < 0.03
      ) {
        node.style.transform = '';
        rafId = 0;
        return;
      }

      node.style.transform = `perspective(1100px) rotateX(${curRX.toFixed(2)}deg) rotateY(${curRY.toFixed(2)}deg)`;
      rafId = requestAnimationFrame(animate);
    }

    const onEnter = (e: PointerEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = performance.now();
    };

    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      const dt = Math.max(8, now - lastT);
      const vx = (e.clientX - lastX) / dt;
      const vy = (e.clientY - lastY) / dt;
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = now;

      targetRY = Math.max(-maxDeg, Math.min(maxDeg, vx * 4.4));
      targetRX = Math.max(-maxDeg, Math.min(maxDeg, -vy * 4.4));

      if (!rafId) rafId = requestAnimationFrame(animate);
    };

    const onLeave = () => {
      targetRX = 0;
      targetRY = 0;
      if (!rafId) rafId = requestAnimationFrame(animate);
    };

    node.addEventListener('pointerenter', onEnter, { passive: true });
    node.addEventListener('pointermove', onMove, { passive: true });
    node.addEventListener('pointerleave', onLeave, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      node.removeEventListener('pointerenter', onEnter);
      node.removeEventListener('pointermove', onMove);
      node.removeEventListener('pointerleave', onLeave);
    };
  };
}

/** Crisp squash-and-stretch spring pulse for stamp impressions & toggles. */
export function triggerSquash(el: HTMLElement | null | undefined): void {
  if (!el || prefersReducedMotion()) return;
  el.classList.remove('is-squashing');
  void el.offsetWidth;
  el.classList.add('is-squashing');
  setTimeout(() => el.classList.remove('is-squashing'), 320);
}
