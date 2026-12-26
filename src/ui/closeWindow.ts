import { DRAWER_EASING, isPhone, prefersReducedMotion } from './motion';

// Animates away the window around `inside`, then runs `onClose`, which should remove it. `pulled` is
// how far down a finger has already moved it.
export function closeWindow(inside: Element, onClose: () => void, pulled = 0) {
  const dialog = inside.closest('dialog');
  const card = dialog?.firstElementChild;
  // `inert` marks a window that's already leaving. It also stops a second tap from doing anything.
  if (!dialog || !card || dialog.inert) return;
  if (prefersReducedMotion()) {
    onClose();
    return;
  }
  dialog.inert = true;
  const phone = isPhone();
  const timing: KeyframeAnimationOptions = {
    duration: phone ? 300 : 150,
    easing: phone ? DRAWER_EASING : 'ease-out',
    fill: 'forwards',
  };
  dialog.animate({ opacity: [1, 0] }, { ...timing, pseudoElement: '::before' });
  const leaving = card.animate(
    phone
      ? { translate: [`0 ${pulled}px`, '0 100%'] }
      : { opacity: [1, 0], transform: ['none', 'translateY(10px) scale(0.98)'] },
    timing,
  );
  // Something else can remove the window first.
  leaving.addEventListener('finish', () => dialog.isConnected && onClose());
}
