"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState } from "react";
import type { FormEvent } from "react";
import { Loader2, LogIn, Sparkles } from "lucide-react";
import { ErrorBanner } from "@/components/ui";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<"credentials" | "demo" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const finish = () => {
    router.push("/");
    router.refresh();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending("credentials");
    setError(null);
    try {
      const result = await signIn("credentials", { email, password, redirect: false });
      if (!result || result.error) {
        setError("Email o contraseña incorrectos.");
        setPending(null);
        return;
      }
      finish();
    } catch {
      setError("No pudimos entrar. Inténtalo otra vez.");
      setPending(null);
    }
  };

  const handleDemo = async () => {
    setPending("demo");
    setError(null);
    try {
      const result = await signIn("credentials", {
        demo: "1",
        email: "demo@freq.app",
        password: "demo",
        redirect: false,
      });
      if (!result || result.error) {
        setError("La demo no está disponible ahora mismo.");
        setPending(null);
        return;
      }
      finish();
    } catch {
      setError("La demo no está disponible ahora mismo.");
      setPending(null);
    }
  };

  return (
    <div className="w-full">
      <div className="mb-7">
        <h1 className="font-display text-4xl leading-none text-ink">Entra en FREQ</h1>
      </div>

      {error ? (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-muted">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-muted/60 focus:border-like/50"
            placeholder="tu@email.com"
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-muted">
            Contraseña
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none transition-colors placeholder:text-muted/60 focus:border-like/50"
            placeholder="••••••••"
          />
        </div>

        <button
          type="submit"
          disabled={pending !== null}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-obsidian transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {pending === "credentials" ? (
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          ) : (
            <LogIn size={16} aria-hidden="true" />
          )}
          Entrar
        </button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-line" />
        <span className="text-[10px] uppercase tracking-[0.2em] text-muted/70">o</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <button
        type="button"
        onClick={() => void handleDemo()}
        disabled={pending !== null}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-like/40 bg-like/10 px-4 py-2.5 text-sm font-semibold text-like transition-colors hover:border-like/70 disabled:opacity-60"
      >
        {pending === "demo" ? (
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        ) : (
          <Sparkles size={16} aria-hidden="true" />
        )}
        Probar demo
      </button>

      <p className="mt-6 text-center text-xs text-muted">
        ¿Sin cuenta?{" "}
        <Link href="/register" className="text-ink underline-offset-4 hover:underline">
          Crear cuenta
        </Link>
      </p>
    </div>
  );
}
