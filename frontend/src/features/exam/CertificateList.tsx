import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getCertificates, type CertificateData } from '../../api';
import { longDate, testName } from './certificateImage';
import { t } from '../../lib/i18n';

/** The player's own certificates. Nothing at all until there is one. */
export default function CertificateList({ token }: { token: string }) {
  const [mine, setMine] = useState<CertificateData[]>([]);
  useEffect(() => {
    if (!token) { setMine([]); return; }
    let stopped = false;
    const stop = new AbortController();
    getCertificates(token, stop.signal).then(({ certificates }) => { if (!stopped) setMine(certificates); }).catch(() => undefined);
    return () => { stopped = true; stop.abort(); };
  }, [token]);
  if (mine.length === 0) return null;
  return (
    <section className="ex-mine" aria-labelledby="ex-mine">
      <h2 id="ex-mine">{t('Your certificates')}</h2>
      <ul>{mine.map((item) => <li key={item.code}><Link to={`/certificate/${item.code}`}>{testName(item)} <ArrowRight size={15} aria-hidden="true" /></Link><span>{t('{0} wpm · {1}', Math.round(item.wpm), longDate(item.playedAt))}</span></li>)}</ul>
    </section>
  );
}
