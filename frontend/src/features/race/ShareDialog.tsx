import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, LoaderCircle, Share2, X } from 'lucide-react';
import { getRankings } from '../../api';
import { countryName } from '../../lib/countries';
import { ordinal } from '../../lib/format';
import { drawShareCard } from './shareCard';

export interface ShareDialogProps {
  name: string;
  country: string | null;
  wpm: number;
  accuracy: number;
  /** e.g. "30 second test" or "Online race · 1st of 4" */
  label: string;
  token: string;
  /** For timed tests, adds the player's rank to the card. */
  rankedSeconds?: number;
  /** Creates the challenge link; falls back to the home page if it fails. */
  createLink: () => Promise<string>;
  onClose: () => void;
}

export default function ShareDialog({ name, country, wpm, accuracy, label, token, rankedSeconds, createLink, onClose }: ShareDialogProps) {
  const [link, setLink] = useState<string | null>(null);
  const [rankLine, setRankLine] = useState<string | null>(null);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    createLink().catch(() => window.location.origin).then((url) => { if (!cancelled) setLink(url); });
    if (token && rankedSeconds) {
      getRankings(token).then(({ tests }) => {
        const test = tests.find((item) => item.seconds === rankedSeconds);
        if (cancelled || !test?.world) return;
        const world = test.world.total >= 10 ? `Top ${Math.max(1, Math.round(test.world.rank / test.world.total * 100))}% worldwide` : `${ordinal(test.world.rank)} worldwide`;
        setRankLine(test.country && country ? `${ordinal(test.country.rank)} in ${countryName(country)} · ${world}` : world);
      }).catch(() => undefined);
    }
    return () => { cancelled = true; };
    // createLink is recreated by the parent on every render; it only needs to run once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!link) return;
    let url = '';
    drawShareCard({ name, country, wpm, accuracy, label, rankLine, link }).then((blob) => {
      url = URL.createObjectURL(blob);
      setImage({ blob, url });
    }).catch(() => setImage(null));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [link, rankLine, name, country, wpm, accuracy, label]);

  const message = `I just typed ${Math.round(wpm)} WPM on KeyRush${rankLine ? ` (${rankLine})` : ''}. Think you can beat me?`;
  const file = image ? new File([image.blob], `keyrush-${Math.round(wpm)}-wpm.png`, { type: 'image/png' }) : null;
  const canShareFile = Boolean(file && navigator.canShare?.({ files: [file] }));

  async function copyLink() {
    if (!link) return;
    await navigator.clipboard.writeText(`${message} ${link}`).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="share-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-title">
        <div className="share-head">
          <div><h2 id="share-title">Challenge your friends</h2><p>Anyone with the link races your exact run, ghost car included.</p></div>
          <button ref={closeButton} className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="share-preview">
          {image ? <img src={image.url} alt={`Share card: ${Math.round(wpm)} WPM, ${Math.round(accuracy)}% accuracy`} /> : <span><LoaderCircle className="spin-icon" size={20} /> Making your card…</span>}
        </div>
        <div className="share-link">
          <input readOnly value={link ?? 'Creating your challenge link…'} aria-label="Challenge link" onFocus={(event) => event.currentTarget.select()} />
          <button className="primary-button compact-button" onClick={copyLink} disabled={!link}>{copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy</>}</button>
        </div>
        <div className="share-targets">
          <a className={`share-target share-whatsapp ${link ? '' : 'share-target-disabled'}`} href={link ? `https://wa.me/?text=${encodeURIComponent(`${message} ${link}`)}` : undefined} target="_blank" rel="noreferrer">WhatsApp</a>
          <a className={`share-target share-x ${link ? '' : 'share-target-disabled'}`} href={link ? `https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}&url=${encodeURIComponent(link)}` : undefined} target="_blank" rel="noreferrer">Post on X</a>
          {canShareFile && file ? (
            <button className="share-target" onClick={() => navigator.share({ files: [file], text: `${message} ${link ?? ''}` }).catch(() => undefined)}><Share2 size={15} /> Instagram & more</button>
          ) : null}
          {image && <a className="share-target" href={image.url} download={`keyrush-${Math.round(wpm)}-wpm.png`}><Download size={15} /> Save image</a>}
        </div>
        {!canShareFile && <p className="share-note">For an Instagram story, save the image and add it to your story with the link.</p>}
      </div>
    </div>
  );
}
