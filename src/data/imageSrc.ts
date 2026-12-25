// Figure and box images in public/ also ship as WebP at the sizes the app draws them, made by
// scripts/make-image-variants.mjs. Remote images have none and load as they are.
const LOCAL = /^(\/(?:figures|boxes)\/.+)\.(?:png|jpe?g|webp|avif)$/;

/** At most 360 px: the shelf, collection, set-mates, box preview and share pages, up to 3x. */
export const smallImg = (src: string) => src.replace(LOCAL, '$1.sm.webp');

/** At most 1200 px: the reveal, the detail hero and the box picker. */
export const largeImg = (src: string) => src.replace(LOCAL, '$1.lg.webp');
