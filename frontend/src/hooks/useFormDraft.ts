import { useCallback, useEffect, useRef } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { clearDraft, loadDraft, saveDraft } from '@/lib/drafts';

/**
 * Persist a react-hook-form's values as a draft so re-opening the dialog
 * restores work in progress after an accidental close.
 *
 * - On mount (and whenever `signature` changes) a stored draft whose
 *   signature matches is applied once via `form.reset`.
 * - Every subsequent value change is saved.
 * - `clear()` removes the draft (call after a successful save; the Modal
 *   reset button also clears it via its `draftKey` prop).
 */
export function useFormDraft<T extends FieldValues>(
  form: UseFormReturn<T>,
  draftKey: string | undefined,
  signature: string,
) {
  const restoredFor = useRef<string | null>(null);

  useEffect(() => {
    if (!draftKey) return;
    const restoreId = `${draftKey}::${signature}`;
    if (restoredFor.current === restoreId) return;
    restoredFor.current = restoreId;
    const draft = loadDraft<T>(draftKey);
    if (draft && draft.signature === signature) {
      form.reset(draft.values);
    }
    // form is intentionally stable for the lifetime of the form instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, signature]);

  useEffect(() => {
    if (!draftKey) return;
    const sub = form.watch((values) => {
      saveDraft(draftKey, values, signature);
    });
    return () => sub.unsubscribe();
  }, [draftKey, signature, form]);

  const clear = useCallback(() => {
    if (draftKey) clearDraft(draftKey);
  }, [draftKey]);

  return { clear };
}
