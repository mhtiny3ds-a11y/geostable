// Polyfill cho Safari < 15.4
if (!Array.prototype.at) {
  Object.defineProperty(Array.prototype, 'at', {
    configurable: true,
    writable: true,
    value: function <T>(this: T[], n: number) {
      const i = Math.trunc(n) || 0;
      return this[i < 0 ? this.length + i : i];
    },
  });
}
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './app.css';

const rootEl = document.getElementById('root')!;
rootEl.innerHTML = '';
(window as unknown as { __geostableBooted?: boolean }).__geostableBooted = true;
createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
