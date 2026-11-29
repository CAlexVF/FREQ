import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-5 w-5 animate-spin text-muted", className)} aria-hidden="true" />;
}

export function Pill({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "like" | "rate" | "pass";
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "border-line bg-white/[0.03] text-muted",
    like: "border-like/30 bg-like/10 text-like",
    rate: "border-rate/30 bg-rate/10 text-rate",
    pass: "border-pass/30 bg-pass/10 text-pass",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium tracking-wide shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="surface-card flex flex-col items-center justify-center gap-4 rounded-2xl px-6 py-16 text-center">
      {icon ? (
        <div className="relative inline-flex h-12 w-12 items-center justify-center rounded-full border border-line bg-elevated text-muted">
          <span
            className="absolute inset-0 -z-10 rounded-full bg-like/25 blur-2xl"
            aria-hidden="true"
          />
          {icon}
        </div>
      ) : null}
      <h3 className="font-display text-2xl tracking-tight text-ink">{title}</h3>
      <p className="max-w-md text-sm leading-relaxed text-muted">{description}</p>
      {action}
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-line bg-surface", className)} aria-hidden="true">
      <div className="skeleton aspect-square w-full rounded-t-2xl" />
      <div className="space-y-2 p-3">
        <div className="skeleton h-3 w-3/4 rounded" />
        <div className="skeleton h-3 w-1/2 rounded" />
      </div>
    </div>
  );
}

/** Mazo de tarjetas en carga: misma silueta que la tarjeta real. */
export function SkeletonDeck({ withReason = false }: { withReason?: boolean }) {
  return (
    <div className="flex flex-col items-center" role="status" aria-busy="true">
      <span className="sr-only">Cargando…</span>

      <div className="relative aspect-[3/4] w-full max-w-[400px] overflow-hidden rounded-[28px] border border-line bg-surface">
        <div className="skeleton absolute inset-0" />
        <div className="skeleton absolute left-4 top-4 h-5 w-20 rounded-full" />

        <div className="absolute inset-x-0 bottom-0 space-y-2 p-5">
          {withReason ? <div className="skeleton h-4 w-28 rounded-full" /> : null}
          <div className="skeleton h-6 w-3/4 rounded-md" />
          <div className="skeleton h-3.5 w-1/3 rounded-md" />
          <div className="skeleton h-3 w-1/4 rounded-md" />
        </div>
      </div>

      <div className="mt-6 flex items-center justify-center gap-3">
        <div className="skeleton h-9 w-28 rounded-full" />
        <div className="skeleton h-9 w-28 rounded-full" />
        <div className="skeleton h-9 w-28 rounded-full" />
      </div>
    </div>
  );
}

/** Fila de lista (Top, Biblioteca) en carga. */
export function SkeletonRow() {
  return (
    <li className="flex items-center gap-3 px-3 py-3 sm:gap-4 sm:px-4">
      <div className="skeleton h-6 w-6 shrink-0 rounded" />
      <div className="skeleton h-12 w-12 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="skeleton h-3.5 w-2/3 rounded" />
        <div className="skeleton h-3 w-1/3 rounded" />
      </div>
      <div className="skeleton h-3 w-12 shrink-0 rounded" />
      <div className="skeleton h-8 w-8 shrink-0 rounded-full" />
    </li>
  );
}

export function SkeletonList({ rows = 8 }: { rows?: number }) {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">Cargando…</span>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {Array.from({ length: rows }).map((_, index) => (
          <SkeletonRow key={index} />
        ))}
      </ul>
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-pass/30 bg-pass/10 px-4 py-3 text-sm text-pass">
      {message}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="relative mb-8 flex flex-col gap-5 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        {eyebrow ? (
          <p className="mb-2.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-like/80">
            <span className="h-px w-6 bg-like/60" aria-hidden="true" />
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-display text-4xl leading-[0.95] tracking-[-0.01em] text-ink sm:text-[3.25rem]">
          {title}
        </h1>
        {description ? (
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      <span className="hairline absolute inset-x-0 bottom-0" aria-hidden="true" />
    </header>
  );
}
