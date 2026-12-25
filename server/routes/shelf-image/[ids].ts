import { defineHandler } from 'void';
import { html } from 'void/html';
import { renderOgImage } from 'void/image';
import { friendCount, readShelf, type SharedFigure } from '../../shelf.ts';

const SHOWN = 5;
const fredoka = {
  name: 'Fredoka',
  data: {
    url: 'https://fonts.gstatic.com/s/fredoka/v17/X7nP4b87HvSqjb_WIi2yDCRwoQ_k7367_B-i2yQag0-mac3OLyX8EemKttxNbhku.woff2',
  },
};

// Figures are drawn as boxes in their colors. Social apps keep copies of this image that can't be
// taken back, so it holds no product photos.
const box = ({ color, rarity }: SharedFigure) =>
  html`<div style="width: 196px; text-align: center">
    <div
      style="height: 40px; border-radius: 16px; background: ${color}; filter: brightness(0.93)"
    ></div>
    <div
      style="width: 172px; height: 132px; margin: -10px auto 0; padding-top: 22px; box-sizing: border-box; border-radius: 0 0 20px 20px; background: ${color}; box-shadow: inset 0 -16px 0 rgba(74, 59, 82, 0.08)"
    >
      <div
        style="width: 76px; margin: auto; border-radius: 50%; background: white; font-size: 46px; line-height: 76px; color: ${
          rarity === 'secret' ? '#f0a040' : '#e27fab'
        }"
      >
        ${rarity === 'secret' ? '★' : '♥'}
      </div>
    </div>
  </div>`;

const card = (shelf: SharedFigure[]) => {
  const shown = shelf.slice(0, SHOWN);
  const more = shelf.length - shown.length;
  return html`<div
    style="position: relative; width: 1200px; height: 630px; box-sizing: border-box; padding: 64px 72px 0; background: #fbf7f0; color: #4a3b52"
  >
    <div style="font-size: 76px; line-height: 1.1">a shelf of ${friendCount(shelf)}</div>
    <div style="margin-top: 12px; font-size: 34px; color: #6e5a78">
      Focus Friends · collected one focus session at a time
    </div>
    <div
      style="position: absolute; left: 0; right: 0; bottom: 0; height: 348px; background: #fdf0de"
    ></div>
    <div
      style="position: absolute; left: 36px; right: 36px; bottom: 122px; display: flex; justify-content: center; gap: 32px"
    >
      ${shown.map(box)}
    </div>
    <div
      style="position: absolute; left: 0; right: 0; bottom: 0; height: 122px; background: #e2c59b"
    ></div>
    <div
      style="position: absolute; left: 36px; right: 36px; bottom: 0; height: 110px; display: flex; align-items: center; justify-content: center; gap: 16px; text-align: center; font-size: 26px; line-height: 1.1"
    >
      ${shown.map(({ name }) => html`<div style="width: 212px">${name}</div>`)}
    </div>
    ${
      more
        ? html`<div
            style="position: absolute; top: 72px; right: 72px; padding: 12px 26px; border-radius: 40px; background: #ffcbe1; font-size: 34px"
          >
            +${more} more
          </div>`
        : ''
    }
  </div>`;
};

export const GET = defineHandler(async (c) => {
  const shelf = readShelf(c.req.param('ids'));
  // Each new image uses browser time, which Cloudflare limits, so one count covers everyone.
  const { success } = await c.env.SHELF_IMAGE_LIMITER.limit({ key: 'all' });
  if (!shelf.length || !success) return c.redirect('/link-preview.png');

  try {
    const image = await renderOgImage(card(shelf), {
      fonts: [fredoka],
      font: ['Fredoka', 'sans-serif'],
    });
    return c.body(image, 200, {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400',
    });
  } catch (error) {
    console.error('Shelf image failed', error);
    return c.redirect('/link-preview.png');
  }
});
