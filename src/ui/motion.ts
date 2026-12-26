export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The same width as `breakpoints.mobile`, where windows are drawers at the bottom of the screen.
export const isPhone = () => matchMedia('(max-width: 760px)').matches;

// Starts fast and settles slowly, like a phone's own drawers. ModalCard.tsx opens with it too.
export const DRAWER_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
