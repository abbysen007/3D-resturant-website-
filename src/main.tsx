import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initThemeAndMotion } from './services/themeMotionService';

// Apply Mango Berry Cream / Midnight Berry theme and adaptive motion before first paint
initThemeAndMotion();

createRoot(document.getElementById('root')!).render(<App />);
