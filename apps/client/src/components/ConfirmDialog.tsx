import { useEffect, useRef, type KeyboardEvent } from "react";
import { useBackHandler } from "../platform/backHandlers.ts";

type Props = {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Modal confirmation. Focus starts on Cancel, stays on the two buttons and
 * returns to the opener; Escape, a tap outside or Android Back cancels.
 */
export function ConfirmDialog(p: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useBackHandler(p.onCancel);
  useEffect(() => {
    const opener = document.activeElement;
    cancelRef.current?.focus();
    return () => {
      // Back to the opener, unless the action already moved focus on.
      const active = document.activeElement;
      if (
        (active === null || active === document.body) &&
        opener instanceof HTMLElement &&
        opener.isConnected
      )
        opener.focus();
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      p.onCancel();
    } else if (e.key === "Tab") {
      e.preventDefault();
      const next =
        document.activeElement === cancelRef.current
          ? confirmRef.current
          : cancelRef.current;
      next?.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <div
        data-testid="confirm-backdrop"
        aria-hidden="true"
        className="sheet-backdrop absolute inset-0 bg-black/60"
        onClick={p.onCancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-body"
        onKeyDown={onKeyDown}
        className="sheet-enter relative max-h-full w-full max-w-sm overflow-y-auto [overflow-wrap:anywhere] rounded-2xl bg-surface p-5"
      >
        <h2 id="confirm-title" className="text-lg font-semibold">
          {p.title}
        </h2>
        <p id="confirm-body" className="mt-2 text-muted">
          {p.body}
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            ref={cancelRef}
            type="button"
            className="min-h-11 rounded-xl px-4"
            onClick={p.onCancel}
          >
            {p.cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={`min-h-11 rounded-xl px-4 font-semibold ${p.danger === true ? "bg-danger text-bg" : "bg-accent text-bg"}`}
            onClick={p.onConfirm}
          >
            {p.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
