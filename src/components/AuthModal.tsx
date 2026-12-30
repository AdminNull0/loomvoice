"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { SessionUser } from "@/lib/shared-types";

export function AuthModal({
  open,
  backendConfigured,
  onClose,
  onSuccess,
}: {
  open: boolean;
  backendConfigured: boolean;
  onClose: () => void;
  onSuccess: (user: SessionUser) => void;
}) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const endpoint = mode === "signin" ? "/api/auth/signin" : "/api/auth/signup";
      const payload = mode === "signin" ? { email, password } : { name, email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; user?: SessionUser };
      if (!res.ok || !body.user) {
        setError(body.error ?? "Authentication could not be completed.");
        return;
      }
      onSuccess(body.user);
    } catch {
      setError("Network error while reaching the authentication service.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "oklch(21.5% 0.022 58 / 0.45)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <button
        type="button"
        aria-label="Dismiss sign in dialog"
        onClick={onClose}
        className="fixed inset-0 w-full h-full cursor-default bg-transparent border-0"
      />
      <div className="relative z-10 w-full max-w-md rounded-[var(--radius-outer)] border border-border-strong bg-surface-raised p-6">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2
              id="auth-modal-title"
              className="m-0 font-serif text-2xl font-medium text-text-primary leading-tight"
            >
              {mode === "signin" ? "Weaver sign in" : "Create weaver account"}
            </h2>
            <p className="mt-1 mb-0 text-sm text-text-muted">
              Optional — weave &amp; export freely, or sign in to keep private heirlooms under PostgreSQL RLS.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 inline-flex items-center justify-center rounded-[var(--radius-control)] border border-border-hairline text-text-muted hover:text-text-primary cursor-pointer"
            aria-label="Close sign in dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!backendConfigured && (
          <div className="mb-4 rounded-[var(--radius-inner)] border border-accent-ochre/40 bg-surface-ochre-tint px-3.5 py-2.5 text-xs text-text-primary">
            Cloud authentication connects automatically once deployed to AWS Amplify Gen 3. You can still weave and export .WIF / .WAV / .SVG files locally.
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {mode === "signup" && (
            <label className="flex flex-col gap-1.5 text-xs font-medium text-text-secondary">
              Display name
              <input
                type="text"
                name="name"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-h-11 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-sm text-text-primary"
                placeholder="e.g. Elena Morales"
              />
            </label>
          )}

          <label className="flex flex-col gap-1.5 text-xs font-medium text-text-secondary">
            Email address
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-11 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-sm text-text-primary"
              placeholder="weaver@example.com"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-text-secondary">
            Password (minimum 10 characters)
            <input
              type="password"
              name="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              required
              minLength={10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-11 px-3 rounded-[var(--radius-control)] border border-border-strong bg-surface-canvas text-sm text-text-primary"
            />
          </label>

          {error && (
            <p role="alert" className="m-0 text-xs font-medium text-accent-cochineal">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || !backendConfigured}
            className="mt-1 min-h-11 rounded-[var(--radius-control)] bg-accent-indigo text-text-inverse text-sm font-semibold hover:bg-accent-indigo-hover disabled:opacity-50 cursor-pointer atelier-press"
          >
            {busy
              ? "Connecting…"
              : mode === "signin"
                ? "Sign in with Amplify Auth"
                : "Create account"}
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-border-hairline flex items-center justify-between text-xs text-text-muted">
          <span>
            {mode === "signin" ? "New to LoomVoice?" : "Already have an account?"}
          </span>
          <button
            type="button"
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setError("");
            }}
            className="font-semibold text-accent-indigo hover:underline cursor-pointer"
          >
            {mode === "signin" ? "Create weaver account" : "Sign in instead"}
          </button>
        </div>
      </div>
    </div>
  );
}
