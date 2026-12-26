import * as stylex from '@stylexjs/stylex';

// The pictures have wide margins, so each is drawn larger than the box that clips it.
export const figurePicture = stylex.create({
  crop: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    transform: 'scale(1.35)',
  },
});
