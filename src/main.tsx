import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {DeviceLayoutProvider} from './contexts/DeviceLayoutContext';
import './index.css';

if ('serviceWorker' in navigator) {
  registerSW({immediate: true});
}

createRoot(document.getElementById('root')!).render(
  <DeviceLayoutProvider>
    <App />
  </DeviceLayoutProvider>
);
