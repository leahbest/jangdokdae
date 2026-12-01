import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { applySettings } from './lib/settings';

// 저장된 화면 모드·표지 색을 그리기 전에 먼저 적용해요(깜빡임 방지).
applySettings();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// 홈 화면 앱용 서비스 워커 (배포 버전에서만)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* 없어도 앱은 동작해요 */ });
  });
}
