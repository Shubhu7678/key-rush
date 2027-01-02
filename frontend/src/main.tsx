import { watchProblems } from './app/errorReports.ts';
import { appLanguage, setWords } from './lib/i18n.ts';
import './styles/index.css';

watchProblems();

/** The words come first: many texts are read the moment their file is loaded. */
async function begin() {
  if (appLanguage === 'hindi') {
    document.documentElement.lang = 'hi';
    // Without the list, which an outage could cause, the app still works in English.
    await import('./text/hindiWords.ts').then(({ hindiWords }) => setWords(hindiWords), () => { document.documentElement.lang = 'en'; });
  }
  await import('./start.tsx');
}
void begin();
