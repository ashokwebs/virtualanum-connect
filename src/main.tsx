import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { getBrowserDb } from './db/client.ts';

// Start PGlite WASM & IndexedDB initialization immediately before first React paint
void getBrowserDb();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
