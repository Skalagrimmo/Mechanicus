import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { isNativeApp } from './platform';
import './index.css';

// Register PWA service worker in supported environments
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD && !isNativeApp()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('PWA ServiceWorker registration failed:', err);
    });
  });
}

// Detect stylesheet layer support, or a failed utility stylesheet, without UA guessing.
const probe = document.createElement('div');
probe.className = 'absolute';
probe.style.visibility = 'hidden';
document.body.appendChild(probe);
if (getComputedStyle(probe).position !== 'absolute') {
  document.documentElement.dataset.legacyUi = 'true';
}
probe.remove();

createRoot(document.getElementById('root')!, {
  onUncaughtError: (error) => window.dispatchEvent(new ErrorEvent('error', {
    message: error instanceof Error ? error.message : String(error),
    error
  }))
}).render(<App />);
