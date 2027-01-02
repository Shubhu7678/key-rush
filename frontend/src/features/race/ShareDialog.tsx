import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, Instagram, LoaderCircle, X } from 'lucide-react';
import { getRankings } from '../../api';
import { countryName } from '../../lib/countries';
import { ordinal } from '../../lib/format';
import { CARD_HEIGHT, CARD_WIDTH, drawShareCard } from './shareCard';
import { t } from '../../lib/i18n';

export interface ShareDialogProps {
  name: string;
  country: string | null;
  wpm: number;
  /** null when it is not known for this run. */
  accuracy: number | null;
  /** e.g. "30 second test" or "Online race · 1st of 4" */
  label: string;
  token: string;
  /** For timed tests, adds the player's rank to the card. */
  rankedSeconds?: number;
  /** How many WPM this run beat the player's old record by. 0 or left out when it is no record. */
  recordGain?: number;
  /** A record from earlier, shared from the profile. Its keys were not kept, so the link is no race against it. */
  savedRecord?: boolean;
  /** Typed in Hindi, which the message says, as speeds differ between languages. */
  hindi?: boolean;
  /** Creates the challenge link; falls back to the home page if it fails. */
  createLink: () => Promise<string>;
  onClose: () => void;
}

/** Logos the icon set does not have, or only as an outline. */
const Logo = ({ path, size = 22 }: { path: string; size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"><path d={path} /></svg>;
const WHATSAPP = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z';
const FACEBOOK = 'M14 8.5V6.7c0-.8.5-1 .9-1H17V2h-3c-3 0-4 2-4 4v2.5H7V12h3v10h4V12h2.7l.5-3.5z';
const X_LOGO = 'M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.67l7.73-8.84L1.25 2.25h6.83l4.71 6.23zm-1.16 17.52h1.83L7.08 4.13H5.12z';

export default function ShareDialog({ name, country, wpm, accuracy, label, token, rankedSeconds, recordGain = 0, savedRecord = false, hindi = false, createLink, onClose }: ShareDialogProps) {
  const [link, setLink] = useState<string | null>(null);
  const [rankLine, setRankLine] = useState<string | null>(null);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState('');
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
        const world = test.world.total >= 10 ? t('Top {0}% worldwide', Math.max(1, Math.round(test.world.rank / test.world.total * 100))) : t('{0} worldwide', ordinal(test.world.rank));
        setRankLine(test.country && country ? t('{0} in {1} · {2}', ordinal(test.country.rank), countryName(country), world) : world);
      }).catch(() => undefined);
    }
    return () => { cancelled = true; };
    // createLink is recreated by the parent on every render; it only needs to run once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isRecord = recordGain > 0;
  const cardLabel = isRecord ? t('New personal best · {0}', label) : savedRecord ? t('Personal best · {0}', label) : label;
  const speed = t('{0} WPM', Math.round(wpm));
  const title = isRecord ? t('New personal best!') : savedRecord ? t('Your personal best') : t('Challenge your friends');
  const intro = isRecord ? t('{0} WPM over your old best. See who can beat it.', recordGain)
    : savedRecord ? t('Share it and see who can beat you.')
      : t('Anyone with the link races your exact run.');

  useEffect(() => {
    // The rank arrives later and the card is drawn again; an older drawing must not replace the newer one.
    let stale = false;
    let url = '';
    drawShareCard({ name, country, wpm, accuracy, label: cardLabel, rankLine }).then((blob) => {
      if (stale) return;
      url = URL.createObjectURL(blob);
      setImage({ blob, url });
    }).catch(() => { if (!stale) setImage(null); });
    return () => { stale = true; if (url) URL.revokeObjectURL(url); };
  }, [rankLine, name, country, wpm, accuracy, cardLabel]);

  const typed = hindi ? t('{0} in Hindi', speed) : speed;
  const message = t('{0}{1}. Think you can beat me?', savedRecord ? t('My personal best on KeyRush is {0}', typed) : t('{0}I just typed {1} on KeyRush', isRecord ? `${t('New personal best!')} ` : '', typed), rankLine ? ` (${rankLine})` : '');
  const file = image ? new File([image.blob], `keyrush-${Math.round(wpm)}-wpm.png`, { type: 'image/png' }) : null;
  const canShareFile = Boolean(file && navigator.canShare?.({ files: [file] }));
  // Only a phone's share menu has Instagram in it.
  const onPhone = canShareFile && window.matchMedia('(pointer: coarse)').matches;
  const off = link ? '' : 'share-off';

  const shareFile = () => { if (file) navigator.share({ files: [file], text: `${message} ${link ?? ''}` }).catch(() => undefined); };

  /** Instagram has no link to post through, so a computer gets the picture and the link to post by hand. */
  async function shareOnInstagram() {
    if (!image || !link) return;
    if (onPhone) return shareFile();
    const download = document.createElement('a');
    download.href = image.url;
    download.download = `keyrush-${Math.round(wpm)}-wpm.png`;
    download.click();
    const linkCopied = await navigator.clipboard.writeText(link).then(() => true, () => false);
    setNote(t('Image saved{0}. Add the image to your Instagram story, then put the link on it with a link sticker.', linkCopied ? ` ${t('and link copied')}` : ''));
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      setNote(t('Copy this link: {0}', link));
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return createPortal(
    <div className="share-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-title">
        <div className="share-head">
          <div><h2 id="share-title">{title}</h2><p>{intro}</p></div>
          <button ref={closeButton} className="icon-button share-close" onClick={onClose} aria-label={t('Close')}><X size={18} /></button>
        </div>
        <div className="share-preview" style={{ aspectRatio: `${CARD_WIDTH} / ${CARD_HEIGHT}` }}>
          {image ? <img src={image.url} alt={t('Share card: {0} WPM{1}', Math.round(wpm), accuracy === null ? '' : t(', {0}% accuracy', Math.round(accuracy)))} /> : <span><LoaderCircle className="spin-icon" size={20} /> {t('Making your card…')}</span>}
        </div>
        <div className="share-apps">
          <a className={off} href={link ? `https://wa.me/?text=${encodeURIComponent(`${message} ${link}`)}` : undefined} target="_blank" rel="noreferrer"><span><Logo path={WHATSAPP} /></span>WhatsApp</a>
          <button type="button" className={image && link ? '' : 'share-off'} onClick={() => void shareOnInstagram()} disabled={!image || !link}><span><Instagram size={22} aria-hidden="true" /></span>Instagram</button>
          <a className={off} href={link ? `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}` : undefined} target="_blank" rel="noreferrer"><span><Logo path={FACEBOOK} /></span>Facebook</a>
          <a className={off} href={link ? `https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}&url=${encodeURIComponent(link)}` : undefined} target="_blank" rel="noreferrer" aria-label={t('X, formerly Twitter')}><span><Logo path={X_LOGO} size={19} /></span>X</a>
        </div>
        <div className="share-actions">
          <button type="button" className="share-copy" onClick={() => void copyLink()} disabled={!link}>{copied ? <><Check size={17} /> {t('Copied')}</> : <><Copy size={17} /> {t('Copy link')}</>}</button>
          <a className={image ? '' : 'share-off'} href={image?.url} download={`keyrush-${Math.round(wpm)}-wpm.png`}><Download size={17} /> {t('Save image')}</a>
        </div>
        <p className="share-note" role="status">{note}</p>
      </div>
    </div>,
    document.body,
  );
}
