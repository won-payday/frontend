import type { ButtonHTMLAttributes } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary';
  /** Prevent repeat actions while a request is pending; the caller supplies the visible label. */
  loading?: boolean;
};

export function Button({ variant = 'primary', className = '', type = 'button', disabled, loading = false, ...props }: Props) {
  return (
    <button
      {...props}
      type={type}
      className={['button', `button--${variant}`, className].filter(Boolean).join(' ')}
      disabled={disabled || loading}
      aria-busy={loading || props['aria-busy']}
    />
  );
}
