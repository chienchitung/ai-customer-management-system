import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import Modal from './Modal';
import { t } from '../localization';

// In-app replacement for window.confirm, styled like the rest of the UI.

interface ConfirmOptions {
  /** Asking whether to throw away unsaved work: clearer labels, and Enter keeps it. */
  discard?: boolean;
  danger?: boolean;
  confirmLabel?: string;
  cancelLabel?: string;
}

type ConfirmFn = (message: string, options?: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn>(async () => false);

export const useConfirm = () => useContext(ConfirmContext);

export const ConfirmProvider: React.FC<{ language: 'en' | 'zh'; children: React.ReactNode }> = ({ language, children }) => {
  const [state, setState] = useState<{ message: string; options: ConfirmOptions } | null>(null);
  const resolver = useRef<((v: boolean) => void) | undefined>(undefined);

  const confirm = useCallback<ConfirmFn>((message, options = {}) => {
    setState({ message, options });
    return new Promise<boolean>(resolve => { resolver.current = resolve; });
  }, []);

  const close = (value: boolean) => {
    resolver.current?.(value);
    resolver.current = undefined;
    setState(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal size="sm" isOpen={!!state} onClose={() => close(false)} title={t('confirm.title', language)}>
        <p className="text-sm text-text-primary whitespace-pre-wrap">{state?.message}</p>
        <div className="flex justify-end gap-2 mt-6">
          <button autoFocus={state?.options.discard} onClick={() => close(false)} className="btn btn-secondary">
            {state?.options.cancelLabel ?? t(state?.options.discard ? 'confirm.keepEditing' : 'confirm.cancel', language)}
          </button>
          <button
            autoFocus={!state?.options.discard}
            onClick={() => close(true)}
            className={`btn ${state?.options.danger ? 'btn-danger' : 'btn-primary'}`}
          >
            {state?.options.confirmLabel ?? (state?.options.discard ? t('confirm.discard', language) : undefined) ?? t('confirm.ok', language)}
          </button>
        </div>
      </Modal>
    </ConfirmContext.Provider>
  );
};
