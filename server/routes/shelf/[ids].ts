import { defineHandler } from 'void';
import { html } from 'void/html';
import { friendCount, readShelf, shelfPath } from '../../shelf.ts';

// A plain page, so a shared shelf opens without loading the app.
export const GET = defineHandler(async (c) => {
  const shelf = readShelf(c.req.param('ids'));
  if (!shelf.length) return c.redirect('/');

  const { origin } = new URL(c.req.url);
  const title = `A shelf of ${friendCount(shelf)} · Focus Friends`;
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
          <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <meta name="robots" content="noindex" />
          <title>${title}</title>
          <meta name="description" content="${description}" />
          <meta property="og:type" content="website" />
          <meta property="og:site_name" content="Focus Friends" />
          <meta property="og:title" content="${title}" />
          <meta property="og:description" content="${description}" />
          <meta property="og:url" content="${origin}/shelf/${shelfPath(shelf)}" />
          <meta property="og:image" content="${origin}/shelf-image/${shelfPath(shelf)}" />
          <meta property="og:image:width" content="1200" />
          <meta property="og:image:height" content="630" />
          <meta
            property="og:image:alt"
            content="A Focus Friends shelf with ${friendCount(shelf)}"
          />
          <meta name="twitter:card" content="summary_large_image" />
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
            ul {
              width: 100%;
              max-width: 860px;
              box-sizing: border-box;
              margin: 0;
              padding: 28px 16px 14px;
              display: flex;
              flex-wrap: wrap;
              justify-content: center;
              gap: 20px 12px;
              list-style: none;
              background: linear-gradient(#fdf0de, #f9e7ce);
              border-radius: 24px 24px 0 0;
              border-bottom: 20px solid #e2c59b;
            }
            li {
              width: 120px;
              font-size: 13px;
              line-height: 1.25;
              color: #7d5c3a;
            }
            img {
              display: block;
              width: 100px;
              height: 100px;
              margin: 0 auto 6px;
              object-fit: contain;
              filter: drop-shadow(0 9px 6px rgba(74, 59, 82, 0.22));
            }
            small {
              display: block;
              color: #a8467a;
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
          <h1>a shelf of ${friendCount(shelf)}</h1>
          <p>Collected one focus session at a time.</p>
          <ul>
            ${shelf.map(
              (figure) =>
                html`<li>
                  <img src="${figure.img}" alt="" />${figure.name}
                  ${figure.rarity === 'secret' ? html`<small>★ secret</small>` : ''}
                </li>`,
            )}
          </ul>
          <a class="start" href="/">start your own shelf</a>
        </body>
      </html>`,
  );
});
