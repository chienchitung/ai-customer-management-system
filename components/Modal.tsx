import React, { useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { CloseIcon } from './icons';
import { useConfirm } from './ConfirmDialog';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Set while there is unsaved work: asked before Esc, the X or a click outside throws it away. */
  confirmClose?: string;
}

const SIZES = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' };

const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children, size = 'lg', confirmClose }) => {
  const confirm = useConfirm();
  const requestClose = async () => { if (!confirmClose || await confirm(confirmClose, { danger: true, discard: true })) onClose(); };
  const closeRef = useRef(requestClose);
  closeRef.current = requestClose;
  // A drag that starts inside (selecting text) and ends outside is not a click outside.
  const pressedOutside = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  // Close on Escape, but only the topmost dialog when one opens over another.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const open = document.querySelectorAll('[role=dialog][aria-modal=true]');
      if (open.length && open[open.length - 1] !== dialogRef.current) return;
      e.preventDefault(); // one Esc closes one dialog
      void closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  if (!isOpen) return null;

  // Render the modal using a portal to attach it to the body, ensuring it's on top of other content.
  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 bg-black/40 backdrop-blur-[2px] flex items-center justify-center z-50 p-4"
      onMouseDown={e => { pressedOutside.current = e.target === e.currentTarget; }}
      onClick={() => { if (pressedOutside.current) void requestClose(); }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`bg-surface rounded-xl shadow-2xl w-full ${SIZES[size]} border border-border flex flex-col max-h-[90vh] animate-fade-in`}
        onClick={e => e.stopPropagation()} // Prevent closing when clicking inside the modal content.
      >
        <div className="flex justify-between items-center h-14 px-5 border-b border-border flex-shrink-0">
          <h2 className="text-base font-semibold truncate">{title}</h2>
          <button onClick={() => void requestClose()} aria-label="Close" className="btn btn-ghost btn-icon">
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default Modal;
