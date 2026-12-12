import * as React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { clearDraft } from '@/lib/drafts';

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
  /**
   * Reset the dialog's work in progress: clears the stored draft (when
   * `draftKey` is set), invokes `onReset` (e.g. `form.reset()` for forms
   * whose state lives in the parent page) and remounts the dialog content
   * so any state held inside it starts fresh. Shown as a button immediately
   * to the left of the close (X) button in the header.
   */
  onReset?: () => void;
  /** Draft storage key to clear on reset (see lib/drafts). */
  draftKey?: string;
  /** Hide the reset button (e.g. read-only detail dialogs, ConfirmDialog). */
  hideReset?: boolean;
}

export function Modal({ open, title, onClose, children, wide, onReset, draftKey, hideReset }: ModalProps) {
  // Keep the content mounted (hidden) after the first open so in-progress
  // form state inside the dialog survives an accidental close and is still
  // there when the dialog is re-opened. The reset button discards it.
  const [everOpened, setEverOpened] = React.useState(false);
  const [resetEpoch, setResetEpoch] = React.useState(0);

  React.useEffect(() => {
    if (open) setEverOpened(true);
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleReset = () => {
    if (draftKey) clearDraft(draftKey);
    onReset?.();
    setResetEpoch((e) => e + 1);
  };

  if (!open && !everOpened) return null;
  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4',
        !open && 'hidden',
      )}
      role="dialog"
      aria-modal="true"
      aria-hidden={!open || undefined}
      // Clicking outside the dialog panel (on the backdrop) closes it.
      onMouseDown={(e) => {
        if (open && e.target === e.currentTarget) onClose();
      }}
    >
      <div className={cn('my-8 w-full rounded-xl bg-white shadow-xl dark:bg-slate-900', wide ? 'max-w-3xl' : 'max-w-lg')}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="text-base font-semibold">{title}</h2>
          <div className="flex items-center gap-1">
            {!hideReset && (
              <button
                type="button"
                onClick={handleReset}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Reset form"
                title="Reset form"
              >
                <RotateCcw className="h-[18px] w-[18px]" />
              </button>
            )}
            <button onClick={onClose} className="rounded-md p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div key={resetEpoch} className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, onConfirm, onCancel, confirmLabel = 'Confirm' }: {
  open: boolean; title: string; message: string; onConfirm: () => void; onCancel: () => void; confirmLabel?: string;
}) {
  if (!open) return null;
  return (
    <Modal open={open} title={title} onClose={onCancel} hideReset>
      <p className="text-sm text-slate-600 dark:text-slate-300">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onCancel} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Cancel</button>
        <button onClick={onConfirm} className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700">{confirmLabel}</button>
      </div>
    </Modal>
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
      {children}
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <p className="py-8 text-center text-sm text-slate-500">{message}</p>;
}

export function LoadingState({ message = 'Loading…' }: { message?: string }) {
  return <p className="py-8 text-center text-sm text-slate-500">{message}</p>;
}

export function ErrorState({ message }: { message: string }) {
  return <p className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{message}</p>;
}
