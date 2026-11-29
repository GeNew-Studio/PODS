"use client";

import { useEffect, useState, type ReactNode } from "react";
import { getFile } from "@/lib/db";

const inputClass = "mt-1 w-full rounded border border-[#d5e0de] bg-white px-2 py-1.5 text-sm disabled:bg-[#f3f6f5]";

export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`block text-sm ${wide ? "sm:col-span-2" : ""}`}>
      <span className="text-[#5c6f6d]">{label}</span>
      {children}
      {hint ? <span className="mt-0.5 block text-xs text-[#8a9a98]">{hint}</span> : null}
    </label>
  );
}

export function TextInput({
  value,
  onChange,
  type = "text",
  placeholder,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "datetime-local" | "number";
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <input
      type={type}
      value={value}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className={inputClass}
    />
  );
}

export function NumberInput({
  value,
  onChange,
  disabled,
  min = 0,
  placeholder,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  disabled?: boolean;
  min?: number;
  placeholder?: string;
}) {
  return (
    <input
      type="number"
      min={min}
      value={value ?? ""}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(event) => {
        const raw = event.target.value;
        if (raw === "") return onChange(null);
        const parsed = Number(raw);
        onChange(Number.isFinite(parsed) ? Math.max(min, parsed) : null);
      }}
      className={inputClass}
    />
  );
}

export function TextArea({
  value,
  onChange,
  rows = 3,
  placeholder,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <textarea
      value={value}
      rows={rows}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className={inputClass}
    />
  );
}

export function Choice({
  value,
  options,
  onChange,
  blank = "Select…",
  disabled,
}: {
  value: string;
  options: string[] | { value: string; label: string }[];
  onChange: (value: string) => void;
  blank?: string | null;
  disabled?: boolean;
}) {
  const items = options.map((item) => (typeof item === "string" ? { value: item, label: item } : item));
  return (
    <select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className={inputClass}>
      {blank !== null ? <option value="">{blank}</option> : null}
      {items.map((item) => (
        <option key={item.value} value={item.value}>
          {item.label}
        </option>
      ))}
    </select>
  );
}

// Shows an image kept in IndexedDB. The object URL is released when the image leaves the page.
export function StoredImage({ storedName, alt, className }: { storedName: string; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let created: string | null = null;
    getFile(storedName).then((blob) => {
      if (!active || !blob) return;
      created = URL.createObjectURL(blob);
      setUrl(created);
    });
    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [storedName]);
  if (!url) return <div className={`flex items-center justify-center bg-[#f3f6f5] text-xs text-[#8a9a98] ${className ?? ""}`}>No image</div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className={`object-cover ${className ?? ""}`} />;
}

export function SavedNote({ at }: { at: string | null }) {
  if (!at) return null;
  return <span className="text-xs text-[#5c6f6d]">Saved {new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>;
}
