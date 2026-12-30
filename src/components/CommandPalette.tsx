"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Command, X } from "lucide-react";

export interface PaletteAction {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  run: () => void;
}

export function CommandPalette({
  open,
  actions,
  onClose,
}: {
  open: boolean;
  actions: PaletteAction[];
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) =>
          filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === "Enter" && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
      style={{ backgroundColor: "oklch(21.5% 0.022 58 / 0.42)" }}
      role="dialog"
      aria-modal="true"
      aria-label="LoomVoice command palette"
    >
      <button
        type="button"
        aria-label="Dismiss command palette"
        onClick={onClose}
        className="fixed inset-0 w-full h-full cursor-default bg-transparent border-0"
      />
      <div className="relative z-10 w-full max-w-lg rounded-[var(--radius-outer)] border border-border-strong bg-surface-raised overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border-hairline">
          <Command className="w-4 h-4 text-text-muted shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Jump to a weave structure, preset, or export…"
            className="w-full bg-transparent text-sm text-text-primary placeholder:text-text-muted px-1 py-0.5 rounded-[var(--radius-cell)]"
            aria-label="Search commands"
          />
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded-[var(--radius-control)] text-text-muted hover:bg-surface-inset cursor-pointer"
            aria-label="Close command palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="m-0 p-2 list-none max-h-80 overflow-y-auto" role="listbox">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-text-muted">
              No matching atelier actions found.
            </li>
          ) : (
            filtered.map((action, idx) => (
              <li key={action.id} role="option" aria-selected={idx === activeIndex}>
                <button
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    action.run();
                    onClose();
                  }}
                  className={`w-full px-3 min-h-11 rounded-[var(--radius-control)] flex items-center justify-between gap-3 text-start text-sm cursor-pointer ${
                    idx === activeIndex
                      ? "bg-surface-indigo-tint text-accent-indigo font-medium"
                      : "text-text-primary hover:bg-surface-inset"
                  }`}
                >
                  <span className="truncate">{action.label}</span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-text-muted">{action.category}</span>
                    {action.shortcut && (
                      <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded-[var(--radius-cell)] border border-border-hairline bg-surface-raised text-text-muted">
                        {action.shortcut}
                      </kbd>
                    )}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
