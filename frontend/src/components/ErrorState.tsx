import { useEffect } from 'react';
import { RotateCw, ServerCrash, WifiOff } from 'lucide-react';
import { server } from '../api';

/** What a page shows when its data did not load. Loads by itself once the connection or the server is back. */
export default function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  // Browsers report an unreachable server with these bare messages, which mean nothing to a reader.
  const unreachable = /failed to fetch|networkerror|load failed/i.test(message);
  const Icon = unreachable ? WifiOff : ServerCrash;

  useEffect(() => {
    window.addEventListener('online', onRetry);
    const stop = server.onBack(onRetry);
    return () => { stop(); window.removeEventListener('online', onRetry); };
  }, [onRetry]);

  return (
    <div className="es" role="alert">
      <span className="es-icon"><Icon size={26} aria-hidden="true" /></span>
      <h2>{unreachable ? 'Can’t reach KeyRush' : 'Something went wrong'}</h2>
      <p>{unreachable ? 'Check your internet connection. If that’s fine, our server may be restarting, so give it a moment.' : message}</p>
      <button type="button" className="es-retry" onClick={() => { server.tryNow(); onRetry(); }}><RotateCw size={15} aria-hidden="true" /> Try again</button>
    </div>
  );
}
