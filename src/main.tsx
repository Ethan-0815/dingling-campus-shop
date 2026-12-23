import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/zcool-kuaile';
import App from './App';
import './styles.css';
import './layout.css';
import './shop2.css';

// 键盘操作即时反馈，切回鼠标或触屏后恢复过渡。
document.addEventListener('keydown', () => document.documentElement.setAttribute('data-keyboard', ''), true);
document.addEventListener('pointerdown', () => document.documentElement.removeAttribute('data-keyboard'), true);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
