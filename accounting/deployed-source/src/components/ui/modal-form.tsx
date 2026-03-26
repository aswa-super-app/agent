"use client";

import React from "react";

/* ── InlineForm ───────────────────────────────────────────────────── */

export interface InlineFormProps {
  onSubmit: (e: React.FormEvent) => void;
  saving: boolean;
  error: string;
  submitLabel?: string;
  children: React.ReactNode;
}

/**
 * Replaces the repeated inline `<form>` container pattern:
 *   <form className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
 *     …fields…
 *     {error && <p>…</p>}
 *     <button>…</button>
 *   </form>
 */
export function InlineForm({
  onSubmit,
  saving,
  error,
  submitLabel = "Save",
  children,
}: InlineFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="bg-white border border-gray-200 rounded-lg p-6 space-y-4"
    >
      {children}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={saving}
        className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800 transition-colors disabled:opacity-50"
      >
        {saving ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}

/* ── ModalOverlay ─────────────────────────────────────────────────── */

export interface ModalOverlayProps {
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

/**
 * Replaces the repeated fixed-overlay modal wrapper:
 *   <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
 *     <form className="bg-white rounded-lg shadow-lg p-6 w-full max-w-md space-y-4">…</form>
 *   </div>
 */
export function ModalOverlay({ onClose, title, children }: ModalOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-lg shadow-lg p-6 w-full max-w-md space-y-4">
        {title && (
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 text-xl leading-none"
            >
              &times;
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
