"use client";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 36 36"
        width={compact ? 26 : 30}
        height={compact ? 26 : 30}
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="7" fill="var(--accent-indigo)" />
        <rect x="8" y="6" width="4" height="24" rx="1" fill="var(--surface-canvas)" />
        <rect x="16" y="6" width="4" height="24" rx="1" fill="var(--surface-canvas)" />
        <rect x="24" y="6" width="4" height="24" rx="1" fill="var(--surface-canvas)" />
        <rect x="5" y="10" width="26" height="4" rx="1" fill="var(--accent-ochre)" />
        <rect x="5" y="16" width="26" height="4" rx="2" fill="var(--accent-cochineal)" />
        <rect x="5" y="22" width="26" height="4" rx="1" fill="var(--accent-ochre)" />
        <rect x="8" y="10" width="4" height="4" fill="var(--surface-canvas)" />
        <rect x="24" y="10" width="4" height="4" fill="var(--surface-canvas)" />
        <rect x="16" y="16" width="4" height="4" fill="var(--surface-canvas)" />
        <rect x="8" y="22" width="4" height="4" fill="var(--surface-canvas)" />
        <rect x="24" y="22" width="4" height="4" fill="var(--surface-canvas)" />
      </svg>
      <span className="font-serif text-lg font-medium tracking-tight text-text-primary leading-none">
        LoomVoice
      </span>
    </span>
  );
}
