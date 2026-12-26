import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import App from '../../src/App.tsx';
import { AccountBoard } from './AccountBoard.tsx';
import { useAccountName } from './useAccountName.ts';

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root element.');

createRoot(root).render(
  <StrictMode>
    <App BoardProvider={AccountBoard} canShareShelf useAccountName={useAccountName} />
  </StrictMode>,
);

// Lets the app open when the connection is slow or gone (public/sw.js). Registering after `load`
// keeps it out of the first paint. Checking for a new sw.js on every opening is what lets a fix, or
// the switch-off, reach people on their next visit.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => registration.update())
      .catch(() => undefined);
  });
}
