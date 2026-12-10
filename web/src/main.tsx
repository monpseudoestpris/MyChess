import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { PinGate } from './components/auth/PinGateModal';
import './styles/tokens.css';
import './styles/layout.css';

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <PinGate>
      <App />
    </PinGate>
  </StrictMode>,
);
