"use client";

import type { ReactNode } from "react";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
};

export function Modal({ open, onClose, title, children }: ModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className="admin-modal w-full max-w-lg p-6 shadow-[0_20px_60px_#000a]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 id="modal-title" className="font-heading text-xl text-diamond-gold">
            {title}
          </h2>
          <button
            type="button"
            aria-label="إغلاق"
            onClick={onClose}
            className="flex size-11 items-center justify-center rounded-lg text-2xl text-text-muted hover:bg-white/5 hover:text-foreground"
          >
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
