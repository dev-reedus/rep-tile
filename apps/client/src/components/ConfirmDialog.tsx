import { useEffect, useRef, type KeyboardEvent } from "react";

type Props = {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Modal confirmation. Focus starts on Cancel and stays on the two buttons; Escape cancels. */
export function ConfirmDialog(p: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-body"
        onKeyDown={onKeyDown}
        className="w-full max-w-sm rounded-2xl bg-surface p-5"
      >
        <h2 id="confirm-title" className="text-lg font-semibold">
          {p.title}
        </h2>
        <p id="confirm-body" className="mt-2 text-muted">
          {p.body}
        </p>
        <div className="mt-5 flex justify-end gap-3">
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
