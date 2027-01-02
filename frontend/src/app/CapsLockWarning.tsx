import { useEffect, useState } from 'react';
import { ArrowBigUpDash } from 'lucide-react';
import { t } from '../lib/i18n';

/** Says so when Caps Lock is on while the player is in a typing box. */
export default function CapsLockWarning() {
  const [capsOn, setCapsOn] = useState(false);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    // A browser only reveals Caps Lock through an event, so the last one seen is what counts.
    const read = (event: KeyboardEvent | MouseEvent) => {
      if (typeof event.getModifierState === 'function') setCapsOn(event.getModifierState('CapsLock'));
    };
    const focus = () => setTyping(Boolean(document.activeElement?.classList.contains('typing-input')));
    // Focus has not moved yet while focusout is being handled.
    const blur = () => window.setTimeout(focus);
    window.addEventListener('keydown', read);
    window.addEventListener('keyup', read);
    window.addEventListener('mousedown', read);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', blur);
    focus();
    return () => {
      window.removeEventListener('keydown', read);
      window.removeEventListener('keyup', read);
      window.removeEventListener('mousedown', read);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', blur);
    };
  }, []);

  return (
    <div role="status">
      {capsOn && typing && <p className="caps-warning"><ArrowBigUpDash size={16} aria-hidden="true" /> {t('Caps Lock is on')}</p>}
    </div>
  );
}
