import { defineHandler } from 'void';
import { html } from 'void/html';
import { smallImg } from '../../../src/figures/imageSrc.ts';
import { readShelf, type SharedShelf } from '../../shelf.ts';

function gallery(figures: SharedShelf['shelf']) {
  return html`<ul>
    ${figures.map(
      (figure) =>
        html`<li>
          <img
            src="${smallImg(figure.img)}"
            alt=""
            style="background:${figure.color}"
            loading="lazy"
          />
          <b>${figure.name}</b>
          ${figure.rarity === 'secret' ? html`<strong>★ secret</strong>` : ''}
          <small>${figure.set}</small>
        </li>`,
    )}
  </ul>`;
}

// A plain page, so a shared shelf opens without loading the app.
export const GET = defineHandler(async (c) => {
  const { shelf, collection, path, title: heading, shown, more } = readShelf(c.req.param('ids'));
  if (!shown.length) return c.redirect('/');

  const { origin } = new URL(c.req.url);
  const title = `${heading.charAt(0).toUpperCase()}${heading.slice(1)} · Focus Friends`;
  const image = `${origin}/shelf-image/${path}?v=2`;
  const alt = `${heading} featuring ${shown.map((f) => f.name).join(', ')}${more ? ` and ${more} more` : ''}`;
  const description = 'Collected one focus session at a time. Start a shelf of your own.';

  c.header('Cache-Control', 'public, max-age=3600');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Strict-Transport-Security', 'max-age=31536000');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  return c.html(
    await html`<!doctype html>
      <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <link rel="icon" type="image/png" href="/favicon.png" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <!-- Follows the phone's own text size, where browsers support it. -->
          <meta name="text-scale" content="scale" />
          <meta name="robots" content="noindex" />
          <title>${title}</title>
          <meta name="description" content="${description}" />
          <meta property="og:type" content="website" />
          <meta property="og:site_name" content="Focus Friends" />
          <meta property="og:title" content="${title}" />
          <meta property="og:description" content="${description}" />
          <meta property="og:url" content="${origin}/shelf/${path}" />
          <meta property="og:image" content="${image}" />
          <meta property="og:image:width" content="1200" />
          <meta property="og:image:height" content="630" />
          <meta property="og:image:alt" content="${alt}" />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:image" content="${image}" />
          <meta name="twitter:image:alt" content="${alt}" />
          <link
            rel="stylesheet"
            href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600&family=Nunito:wght@700;800&display=swap"
          />
          <style>
            body {
              min-height: 100dvh;
              box-sizing: border-box;
              margin: 0;
              padding: 48px 20px;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              background: radial-gradient(rgba(211, 182, 240, 0.34) 1.4px, transparent 1.4px) 0 0 /
                26px 26px #fbf7f0;
              color: #4a3b52;
              font:
                700 16px/1.5 Nunito,
                sans-serif;
              text-align: center;
            }
            h1 {
              margin: 0;
              font:
                600 40px/1.15 Fredoka,
                sans-serif;
            }
            p {
              margin: 10px 0 32px;
              color: #6e5a78;
            }
            h2 {
              margin: 0 0 16px;
              font:
                600 24px/1.15 Fredoka,
                sans-serif;
              color: #925478;
            }
            ul + h2 {
              margin-top: 36px;
            }
            ul {
              width: 100%;
              max-width: 940px;
              box-sizing: border-box;
              margin: 0;
              padding: 18px 12px 0;
              display: flex;
              flex-wrap: wrap;
              justify-content: center;
              gap: 16px 12px;
              list-style: none;
              background: linear-gradient(#fdf0de, #f9e7ce);
              border-radius: 24px 24px 0 0;
              border-bottom: 16px solid #e2c59b;
            }
            li {
              width: min(166px, calc(50% - 6px));
              box-sizing: border-box;
              position: relative;
              padding: 8px 8px 16px;
              border-radius: 20px;
              background: white;
              box-shadow: 0 4px 10px #65466812;
              font-size: 1rem;
              line-height: 1.2;
              overflow-wrap: anywhere;
            }
            img {
              display: block;
              width: 100%;
              aspect-ratio: 1;
              margin-bottom: 10px;
              object-fit: contain;
              border-radius: 14px;
            }
            small {
              display: block;
              margin-top: 5px;
              color: #755e7b;
              font-size: 0.75rem;
            }
            strong {
              position: absolute;
              top: -6px;
              right: -3px;
              padding: 4px 10px;
              border-radius: 20px;
              background: #ffe09b;
              color: #704323;
              font-size: 0.8125rem;
            }
            .start {
              margin-top: 36px;
              padding: 14px 28px;
              border-radius: 18px;
              background: #f5a0c4;
              box-shadow: 0 5px 0 #e27fab;
              color: #4a3b52;
              font-weight: 800;
              text-decoration: none;
            }
          </style>
        </head>
        <body>
          <h1>${heading}</h1>
          <p>Collected one focus session at a time.</p>
          ${shelf.length && collection.length ? html`<h2>on the shelf</h2>` : ''}
          ${shelf.length ? gallery(shelf) : ''}
          ${shelf.length && collection.length ? html`<h2>also collected</h2>` : ''}
          ${collection.length ? gallery(collection) : ''}
          <a class="start" href="/">start your own shelf</a>
        </body>
      </html>`,
  );
});
