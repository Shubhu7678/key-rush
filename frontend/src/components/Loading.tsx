import Logo from './Logo';
import { t } from '../lib/i18n';

/** Three keys pressing themselves in turn. */
function KeyLoader() {
  return (
    <span className="key-loader" aria-hidden="true">
      <i>K</i><i>E</i><i>Y</i>
    </span>
  );
}

/** Whole-window loader, shown while the account is being checked. */
export function LoadingScreen() {
  return (
    <main className="loading-screen" role="status">
      <Logo size={56} />
      <KeyLoader />
      <span>{t('Warming up your keys…')}</span>
    </main>
  );
}

export type SkeletonShape = 'profile' | 'table' | 'rows' | 'dashboard' | 'race';

const Block = ({ h, w }: { h: number; w?: string }) => <span className="skeleton" style={{ height: h, width: w }} />;

/** Grey outlines in the shape of the content that is on its way, so the page doesn't jump when it arrives. */
export function PageSkeleton({ shape, label }: { shape: SkeletonShape; label: string }) {
  return (
    <div className={`skeleton-page skeleton-${shape}`} role="status">
      <span className="visually-hidden">{label}</span>
      {shape === 'profile' && <><Block h={180} /><Block h={190} /><Block h={120} /></>}
      {shape === 'dashboard' && <><div className="skeleton-grid">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Block h={104} key={i} />)}</div><Block h={220} /><Block h={260} /></>}
      {shape === 'race' && <><Block h={32} w="55%" /><Block h={250} /><Block h={120} /></>}
      {(shape === 'table' || shape === 'rows') && [0, 1, 2, 3, 4].slice(0, shape === 'rows' ? 3 : 5).map((i) => <Block h={shape === 'rows' ? 56 : 30} key={i} />)}
    </div>
  );
}
