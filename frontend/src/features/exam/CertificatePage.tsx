import { useEffect, useState } from 'react';
import { Check, Copy, Download, Printer, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getCertificate, type CertificateData } from '../../api';
import { PageSkeleton } from '../../components/Loading';
import { drawCertificate, longDate, testName } from './certificateImage';
import { t } from '../../lib/i18n';

/** One certificate, for whoever has the link. */
export default function CertificatePage({ code }: { code: string }) {
  const [data, setData] = useState<CertificateData | null>(null);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let stopped = false;
    const stop = new AbortController();
    let url = '';
    setData(null);
    setImage(null);
    setError('');
    getCertificate(code, stop.signal).then(async ({ certificate }) => {
      if (stopped) return;
      setData(certificate);
      const blob = await drawCertificate(certificate);
      if (stopped) return;
      url = URL.createObjectURL(blob);
      setImage({ blob, url });
    }).catch((reason) => { if (!stopped) setError(reason instanceof Error ? reason.message : t('Could not load this certificate.')); });
    return () => { stopped = true; stop.abort(); if (url) URL.revokeObjectURL(url); };
  }, [code]);

  if (error) return <div className="game-zone ct"><h1>{t('Certificate')}</h1><p className="ct-note">{error}</p><Link to="/" className="secondary-button">{t('Take a typing test')}</Link></div>;
  if (!data) return <div className="game-zone ct"><PageSkeleton shape="race" label={t('Loading the certificate')} /></div>;

  const link = `${window.location.origin}/certificate/${data.code}`;
  const fileName = `keyrush-certificate-${Math.round(data.wpm)}-wpm.png`;
  const file = image && new File([image.blob], fileName, { type: 'image/png' });
  const canShare = Boolean(file && navigator.canShare?.({ files: [file] }));
  return (
    <div className="game-zone ct">
      <h1>{t('{0}’s certificate', data.name)}</h1>
      <p className="ct-note"><Check size={16} aria-hidden="true" /> {t('Typed on KeyRush on {0}.', longDate(data.playedAt))}</p>
      <div className="ct-sheet">{image && <img src={image.url} alt={t('{0} typed the {1} at {2} words per minute with {3}% accuracy', data.name, testName(data), Math.round(data.wpm), Math.floor(data.accuracy))} />}</div>
      <div className="ct-actions">
        {image && <a className="primary-button" href={image.url} download={fileName}><Download size={16} /> {t('Download')}</a>}
        <button type="button" className="secondary-button" onClick={() => { navigator.clipboard?.writeText(link).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }).catch(() => undefined); }}>{copied ? <><Check size={16} /> {t('Copied')}</> : <><Copy size={16} /> {t('Copy link')}</>}</button>
        {canShare && file ? <button type="button" className="secondary-button" onClick={() => { navigator.share({ files: [file], text: link }).catch(() => undefined); }}><Share2 size={16} /> {t('Share')}</button>
          : <button type="button" className="secondary-button ct-print" onClick={() => window.print()}><Printer size={16} /> {t('Print')}</button>}
      </div>
    </div>
  );
}
