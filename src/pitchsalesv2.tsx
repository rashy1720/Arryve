import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import PitchDeckSalesV2 from './PitchDeckSalesV2';
import { clarityInit } from './clarity';
import './index.css';
import './pitch.css';

clarityInit();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PitchDeckSalesV2 />
  </StrictMode>,
);
