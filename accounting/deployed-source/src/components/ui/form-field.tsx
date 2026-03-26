"use client";

import React from "react";

/* ── Shared styling tokens ────────────────────────────────────────── */
const LABEL_CLS = "block text-sm font-medium text-gray-700 mb-1";
const INPUT_CLS =
  "w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400";

/* ── FormField (text / date / number inputs) ──────────────────────── */

export interface FormFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  label: string;
  /** Current value (string or number). */
  value: string | number;
  /** Simplified change handler — receives the raw value. */
  onChange: (value: string) => void;
  /** Extra classes appended to the input element. */
  inputClassName?: string;
}

/** Atomic form field replacing the repeated label + input pattern. */
export function FormField({
  label,
  value,
  onChange,
  inputClassName,
  className,
  ...rest
}: FormFieldProps) {
  return (
    <div className={className}>
      <label className={LABEL_CLS}>{label}</label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClassName ? `${INPUT_CLS} ${inputClassName}` : INPUT_CLS}
        {...rest}
      />
    </div>
  );
}

/* ── FormSelect ───────────────────────────────────────────────────── */

export interface SelectOption {
  value: string;
  label: string;
}

export interface FormSelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "onChange" | "value"> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  /** Optional placeholder rendered as a disabled first option. */
  placeholder?: string;
}

/** Atomic select field replacing the repeated label + select pattern. */
export function FormSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
  className,
  ...rest
}: FormSelectProps) {
  return (
    <div className={className}>
      <label className={LABEL_CLS}>{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={INPUT_CLS}
        {...rest}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
