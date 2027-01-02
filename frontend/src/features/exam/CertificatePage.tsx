import { useEffect, useState } from 'react';
import { Check, Copy, Download, Printer, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getCertificate, type CertificateData } from '../../api';
import { PageSkeleton } from '../../components/Loading';
import { drawCertificate, longDate, testName } from './certificateImage';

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
    }).catch((reason) => { if (!stopped) setError(reason instanceof Error ? reason.message : 'Could not load this certificate.'); });
    return () => { stopped = true; stop.abort(); if (url) URL.revokeObjectURL(url); };
  }, [code]);

  if (error) return <div className="game-zone ct"><h1>Certificate</h1><p className="ct-note">{error}</p><Link to="/" className="secondary-button">Take a typing test</Link></div>;
  if (!data) return <div className="game-zone ct"><PageSkeleton shape="race" label="Loading the certificate" /></div>;

  const link = `${window.location.origin}/certificate/${data.code}`;
  const fileName = `keyrush-certificate-${Math.round(data.wpm)}-wpm.png`;
  const file = image && new File([image.blob], fileName, { type: 'image/png' });
  const canShare = Boolean(file && navigator.canShare?.({ files: [file] }));
  return (
    <div className="game-zone ct">
      <h1>{data.name}’s certificate</h1>
      <p className="ct-note"><Check size={16} aria-hidden="true" /> Typed on KeyRush on {longDate(data.playedAt)}.</p>
      <div className="ct-sheet">{image && <img src={image.url} alt={`${data.name} typed the ${testName(data)} at ${Math.round(data.wpm)} words per minute with ${Math.floor(data.accuracy)}% accuracy`} />}</div>
      <div className="ct-actions">
        {image && <a className="primary-button" href={image.url} download={fileName}><Download size={16} /> Download</a>}
        <button type="button" className="secondary-button" onClick={() => { navigator.clipboard?.writeText(link).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1800); }).catch(() => undefined); }}>{copied ? <><Check size={16} /> Copied</> : <><Copy size={16} /> Copy link</>}</button>
        {canShare && file ? <button type="button" className="secondary-button" onClick={() => { navigator.share({ files: [file], text: link }).catch(() => undefined); }}><Share2 size={16} /> Share</button>
          : <button type="button" className="secondary-button ct-print" onClick={() => window.print()}><Printer size={16} /> Print</button>}
      </div>
    </div>
  );
}
