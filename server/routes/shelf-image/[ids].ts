import { defineHandler } from 'void';
import { html } from 'void/html';
import { renderOgImage } from 'void/image';
import { smallImg } from '../../../src/figures/imageSrc.ts';
import { readShelf, type SharedShelf } from '../../shelf.ts';

const fredoka = {
  name: 'Fredoka',
  data: {
    url: 'https://fonts.gstatic.com/s/fredoka/v17/X7nP4b87HvSqjb_WIi2yDCRwoQ_k7367_B-i2yQag0-mac3OLyX8EemKttxNbhku.woff2',
  },
};

function card({ shown, title, more }: SharedShelf, origin: string) {
  const size = Math.min(304, Math.floor(1100 / shown.length) - 24);
  return html`<style>
      main {
        width: 1200px;
        height: 630px;
        padding: 50px 60px;
        background: radial-gradient(#eadfeb 2px, transparent 2px) 0 0 / 36px 36px #fbf7f0;
        color: #4a3b52;
        text-align: center;
        font-weight: 600;
      }
      header {
        font-size: 36px;
        color: #97557d;
      }
      h1 {
        font-size: 70px;
        margin: 0;
        line-height: 1.15;
      }
      section {
        position: absolute;
        bottom: 110px;
        left: 0;
        right: 0;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        gap: 24px;
      }
      article {
        width: ${size}px;
        position: relative;
        padding: 10px;
        border-radius: 28px;
        background: #fff;
        box-shadow: 0 7px 16px #6546681c;
      }
      img {
        display: block;
        border-radius: 20px;
        width: 100%;
        height: ${Math.min(232, size - 20)}px;
        object-fit: contain;
      }
      footer {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 72px;
        padding-top: 6px;
        font-size: 24px;
        line-height: 1.05;
      }
      strong,
      aside {
        position: absolute;
        padding: 5px 16px;
        border-radius: 40px;
      }
      strong {
        top: -14px;
        right: -6px;
        background: #ffe09b;
        color: #704323;
        font-size: 22px;
      }
      aside {
        right: 60px;
        top: 50px;
        background: #ffcbe1;
        font-size: 30px;
      }
      .plank {
        position: absolute;
        left: 32px;
        right: 32px;
        bottom: 78px;
        height: 32px;
        background: #f7ddba;
        border-radius: 20px;
        box-shadow:
          0 12px #e2bd95,
          0 20px 24px #65466815;
      }
    </style>
    <main>
      <header>Focus Friends</header>
      <h1>${title}</h1>
      ${more ? html`<aside>+${more} more</aside>` : ''}
      <section>
        ${shown.map(
          (f) =>
            html`<article>
              <img
                src="${new URL(smallImg(f.img), origin).href}"
                style="background:${f.color}"
                alt="${f.name}"
              />
              ${f.rarity === 'secret' ? html`<strong>★ secret</strong>` : ''}
              <footer>${f.name}</footer>
            </article>`,
        )}
      </section>
      <div class="plank"></div>
    </main>`;
}

export const GET = defineHandler(async (c) => {
  const shelf = readShelf(c.req.param('ids'));
  if (!shelf.shown.length) return c.redirect('/collection-preview.png');
  const { success } = await c.env.SHELF_IMAGE_LIMITER.limit({ key: 'all' });
  if (!success) return c.redirect('/collection-preview.png');

  try {
    const image = await renderOgImage(card(shelf, new URL(c.req.url).origin), {
      fonts: [fredoka],
      font: ['Fredoka', 'sans-serif'],
    });
    return c.body(image, 200, {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400',
    });
  } catch (error) {
    console.error('Shelf image failed', error);
    return c.redirect('/collection-preview.png');
  }
});
