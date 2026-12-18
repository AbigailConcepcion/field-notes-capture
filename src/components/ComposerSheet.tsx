import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

interface ComposerSheetProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Bottom sheet on small screens. Uses the native <dialog> for focus trapping,
 * Escape-to-close, an inert background and focus restoration.
 */
export function ComposerSheet({ open, onClose, children }: ComposerSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector('textarea')?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label="New field note"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="sheet-body">
        <div className="sheet-handle" aria-hidden />
        {open && children}
      </div>
    </dialog>
  );
}
