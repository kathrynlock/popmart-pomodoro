import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import App from '../../src/App.tsx';
import { AccountBoard } from './AccountBoard.tsx';
import { useAccountName } from './useAccountName.ts';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App BoardProvider={AccountBoard} canShareShelf useAccountName={useAccountName} />
  </StrictMode>,
);
