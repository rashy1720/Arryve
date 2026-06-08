import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { OutreachApp } from './OutreachApp';
import './outreach.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OutreachApp />
  </StrictMode>,
);
