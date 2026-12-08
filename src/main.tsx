import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { analyticsPath } from '../shared/analytics';
import './index.css';
import './styles/index.css';

const root = ReactDOM.createRoot(document.getElementById('root')!);
if (window.location.pathname.replace(/\/$/, '') === analyticsPath) {
  root.render(<p role="status">Loading analytics…</p>);
  import('./analytics/Dashboard')
    .then(({ default: Dashboard }) =>
      root.render(
        <React.StrictMode>
          <Dashboard />
        </React.StrictMode>
      )
    )
    .catch(() => root.render(<p role="alert">Analytics could not load. Refresh to try again.</p>));
} else {
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
