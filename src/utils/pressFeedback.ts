const PRESSABLE = 'button, [role="button"], .chip, .icon-btn';

let installed = false;

function reducedMotion(): boolean {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function isTransparent(el: HTMLElement): boolean {
  const bg = getComputedStyle(el).backgroundColor;
  return bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)';
}

export function ripple(el: HTMLElement, x?: number, y?: number): void {
  if (reducedMotion()) return;
  const box = el.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return;
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  const round = isTransparent(el);
  const cx = round || x === undefined ? box.width / 2 : x - box.left;
  const cy = round || y === undefined ? box.height / 2 : y - box.top;
  const size = 2 * Math.hypot(Math.max(cx, box.width - cx), Math.max(cy, box.height - cy));
  const clip = document.createElement('span');
  clip.className = round ? 'press-ripple press-ripple--round' : 'press-ripple';
  const wave = document.createElement('span');
  wave.className = 'press-ripple__wave';
  wave.style.width = `${size}px`;
  wave.style.height = `${size}px`;
  wave.style.left = `${cx - size / 2}px`;
  wave.style.top = `${cy - size / 2}px`;
  clip.appendChild(wave);
  el.appendChild(clip);
  wave.addEventListener('animationend', () => clip.remove(), { once: true });
  setTimeout(() => clip.remove(), 1000);
}

function iosTick(): void {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  label.style.display = 'none';
  label.appendChild(input);
  document.body.appendChild(label);
  label.click();
  label.remove();
}

export function haptic(): void {
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(10);
    return;
  }
  if (matchMedia('(pointer: coarse)').matches) iosTick();
}

function pressable(target: EventTarget | null): HTMLElement | undefined {
  if (!(target instanceof Element)) return undefined;
  const el = target.closest<HTMLElement>(PRESSABLE);
  if (!el || (el as HTMLButtonElement).disabled) return undefined;
  return el;
}

export function installPressFeedback(): void {
  if (installed) return;
  installed = true;
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const el = pressable(e.target);
    if (el) ripple(el, e.clientX, e.clientY);
  }, { capture: true, passive: true });
  document.addEventListener('click', (e) => {
    if (e.isTrusted && e.detail > 0 && pressable(e.target)) haptic();
  }, { capture: true, passive: true });
}

export function pressWithFeedback(el: HTMLElement): void {
  el.classList.remove('is-pressed');
  void el.offsetWidth;
  el.classList.add('is-pressed');
  setTimeout(() => el.classList.remove('is-pressed'), 160);
  ripple(el);
  el.click();
}
