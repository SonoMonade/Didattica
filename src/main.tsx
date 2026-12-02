import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

function showFatalError(title: string, detail: string) {
  const root = document.getElementById('root');
  if (root) {
    root.innerHTML = `<pre style="padding:20px;white-space:pre-wrap;font-family:monospace;color:#b00020;background:#fff;border:2px solid #111;margin:16px;">${title}\n\n${detail}</pre>`;
  }
}

window.addEventListener('error', (e) => {
  showFatalError('Errore runtime / caricamento:', `${e.message}\n${e.filename}:${e.lineno}`);
});

window.addEventListener('unhandledrejection', (e) => {
  showFatalError('Promise rifiutata:', String(e.reason));
});

try {
  createRoot(document.getElementById('root')!).render(<App />);
} catch (err: any) {
  showFatalError('Errore mount React:', err?.stack || String(err));
}
