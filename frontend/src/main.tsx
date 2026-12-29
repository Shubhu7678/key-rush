import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import CapsLockWarning from './CapsLockWarning.tsx';
import './styles.css';
import './modern.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App />
      <CapsLockWarning />
    </BrowserRouter>
  </React.StrictMode>,
);
