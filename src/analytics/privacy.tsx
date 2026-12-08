import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import PrivacyControls from './PrivacyControls';

createRoot(document.getElementById('privacy-controls')!).render(
  <StrictMode>
    <PrivacyControls />
  </StrictMode>
);
