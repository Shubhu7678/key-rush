import type { InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { t } from '../../lib/i18n';

interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  onChange: (password: string) => void;
  /** The password can be read instead of dots. */
  shown: boolean;
  onShow: (shown: boolean) => void;
}

/** A password box whose text can be shown. */
export default function PasswordField({ onChange, shown, onShow, ...input }: PasswordFieldProps) {
  return (
    <span className="password-field">
      <input {...input} type={shown ? 'text' : 'password'} onChange={(event) => onChange(event.target.value)} />
      <button type="button" onClick={() => onShow(!shown)} aria-label={shown ? t('Hide password') : t('Show password')} aria-pressed={shown}>
        {shown ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </span>
  );
}
