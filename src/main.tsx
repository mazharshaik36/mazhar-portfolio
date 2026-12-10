import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './styles/index.css';

const root = ReactDOM.createRoot(document.getElementById('root')!);
const url = new URL(window.location.href);
const legacyPrivacyPath = url.pathname.replace(/\/$/, '') === '/privacy';
const openPrivacy = legacyPrivacyPath || url.searchParams.get('privacy') === '1';

if (openPrivacy) {
  // The Vercel redirect sends the query marker. Vite serves the SPA at the legacy path.
  if (legacyPrivacyPath) url.pathname = '/';
  url.searchParams.delete('privacy');
  window.history.replaceState(window.history.state, '', url);
}

root.render(
  <React.StrictMode>
    <App openPrivacyOnLoad={openPrivacy} />
  </React.StrictMode>
);
