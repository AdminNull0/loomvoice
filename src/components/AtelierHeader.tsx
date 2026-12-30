"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Search, User, X } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { AuthModal } from "./AuthModal";
import type { SessionUser } from "@/lib/shared-types";

const NAV_ITEMS = [
  { href: "/", label: "Studio" },
  { href: "/gallery", label: "Archive" },
  { href: "/architecture", label: "Architecture" },
];

export function AtelierHeader() {
  const pathname = usePathname();
  const [backendConfigured, setBackendConfigured] = useState<boolean | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d) setBackendConfigured(Boolean(d.backendConfigured));
      })
      .catch(() => {
        if (active) setBackendConfigured(false);
      });

    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.authenticated && d.user) setUser(d.user);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const triggerCommandPalette = () => {
    window.dispatchEvent(new CustomEvent("loomvoice:open-command"));
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/signout", { method: "POST" }).catch(() => {});
    setUser(null);
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border-hairline bg-surface-raised/95 backdrop-blur-xs">
        <div className="mx-auto max-w-[1360px] h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <Link
              href="/"
              className="shrink-0 no-underline py-1"
              aria-label="LoomVoice home"
            >
              <BrandMark />
            </Link>

            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-3 min-h-9 inline-flex items-center rounded-[var(--radius-control)] text-sm font-medium no-underline whitespace-nowrap ${
                      isActive
                        ? "bg-surface-indigo-tint text-accent-indigo"
                        : "text-text-secondary hover:bg-surface-inset hover:text-text-primary"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 h-8 rounded-[var(--radius-control)] border border-border-hairline bg-surface-canvas font-mono text-[11px] text-text-secondary tabular-nums"
              title="Live AWS Amplify Gen 3 PostgreSQL 17 connection status"
            >
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  backendConfigured === true
                    ? "bg-accent-sage"
                    : backendConfigured === false
                      ? "bg-accent-ochre"
                      : "bg-border-strong"
                }`}
                aria-hidden="true"
              />
              {backendConfigured === true
                ? "Amplify PG17 · Live"
                : backendConfigured === false
                  ? "Local DSP Mode"
                  : "Checking PG17…"}
            </span>

            {pathname === "/" && (
              <button
                type="button"
                onClick={triggerCommandPalette}
                className="hidden sm:inline-flex items-center gap-2 px-3 min-h-9 rounded-[var(--radius-control)] border border-border-hairline bg-surface-canvas text-xs text-text-secondary hover:border-border-strong cursor-pointer atelier-press"
                aria-label="Open quick command palette"
              >
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Actions</span>
                <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded-[var(--radius-cell)] border border-border-hairline bg-surface-raised text-text-muted">
                  Ctrl K
                </kbd>
              </button>
            )}

            {user ? (
              <div className="hidden sm:flex items-center gap-2">
                <span className="text-xs font-medium text-text-secondary max-w-[140px] truncate">
                  {user.name}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-3 min-h-9 rounded-[var(--radius-control)] border border-border-hairline bg-surface-canvas text-xs font-medium text-text-primary hover:border-border-strong cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 min-h-9 rounded-[var(--radius-control)] border border-border-strong bg-surface-raised text-xs font-medium text-text-primary hover:bg-surface-inset cursor-pointer atelier-press"
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-[var(--radius-control)] border border-border-hairline bg-surface-canvas text-text-primary cursor-pointer"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-border-hairline bg-surface-raised px-4 py-3 flex flex-col gap-1.5"
          >
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`px-3 min-h-11 inline-flex items-center rounded-[var(--radius-control)] text-sm font-medium no-underline ${
                    isActive
                      ? "bg-surface-indigo-tint text-accent-indigo"
                      : "text-text-secondary hover:bg-surface-inset"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="pt-2 mt-1 border-t border-border-hairline flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-text-secondary">
                <span
                  className={`inline-block w-2 h-2 rounded-full ${
                    backendConfigured === true ? "bg-accent-sage" : "bg-accent-ochre"
                  }`}
                  aria-hidden="true"
                />
                {backendConfigured === true ? "Amplify PG17 · Live" : "Local DSP Mode"}
              </span>
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    handleSignOut();
                    setMobileMenuOpen(false);
                  }}
                  className="px-3 min-h-10 rounded-[var(--radius-control)] border border-border-strong text-xs font-medium text-text-primary cursor-pointer"
                >
                  Sign out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="px-3 min-h-10 rounded-[var(--radius-control)] border border-border-strong text-xs font-medium text-text-primary cursor-pointer"
                >
                  Sign in
                </button>
              )}
            </div>
          </nav>
        )}
      </header>

      <AuthModal
        open={authOpen}
        backendConfigured={backendConfigured === true}
        onClose={() => setAuthOpen(false)}
        onSuccess={(signedInUser) => {
          setUser(signedInUser);
          setAuthOpen(false);
        }}
      />
    </>
  );
}
