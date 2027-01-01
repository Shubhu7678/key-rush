import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import ErrorCatcher from './ErrorCatcher.tsx';
import { watchProblems } from './errorReports.ts';
import { preparePages } from './pages.tsx';
import CapsLockWarning from './CapsLockWarning.tsx';
import './styles.css';
import './modern.css';

watchProblems();
preparePages();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorCatcher>
      <BrowserRouter>
        <App />
        <CapsLockWarning />
      </BrowserRouter>
    </ErrorCatcher>
  </React.StrictMode>,
);
