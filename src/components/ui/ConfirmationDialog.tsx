import type { ComponentPropsWithRef } from 'react';

/** Native modal: callers retain control of opening, closing and financial actions. */
export function ConfirmationDialog({ className, ...props }: ComponentPropsWithRef<'dialog'>) {
  return <dialog {...props} className={['login-id-dialog', className].filter(Boolean).join(' ')} />;
}
