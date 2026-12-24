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

createRoot(document.getElementById('root')!).render(<App />);
