import '@/components/Appearance';
import { Capacitor } from '@capacitor/core';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/space-grotesk';
import React from 'react';
import ReactDOM from 'react-dom/client';
import '@/styles/theme.css';
import '@/styles/gymbay.css';
import '@/styles/contrast.css';
import '@/styles/layout.css';
import '@/styles/elevation.css';
import '@/styles/premium.css';
import '@/styles/refine331.css';
import { installInteractions } from '@/components/interactions';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { App } from './App';

installInteractions();
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary title="Não foi possível carregar o GymBay.">
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {
    console.warn('O navegador não conseguiu preparar o acesso sem internet.');
  });
}
