import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './app/App';
import ErrorCatcher from './app/ErrorCatcher.tsx';
import { watchProblems } from './app/errorReports.ts';
import { preparePages } from './app/pages.tsx';
import CapsLockWarning from './app/CapsLockWarning.tsx';
import './styles/index.css';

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
