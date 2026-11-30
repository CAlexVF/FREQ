import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { auth } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Entrar",
  description: "Entra en FREQ o prueba la demo con un clic.",
};

export default async function LoginPage() {
  const session = await auth();
  if (session?.user?.id) redirect("/");

  return (
    <div className="grid min-h-[72vh] items-center gap-12 lg:grid-cols-2">
      <div className="hidden lg:block">
        <p className="mb-5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-like/80">
          <span className="h-px w-8 bg-like/60" aria-hidden="true" />
          Descubrimiento sin algoritmos
        </p>
        <h2 className="font-display text-6xl leading-[0.92] tracking-[-0.01em] text-ink">
          Escucha
          <br />
          sin algoritmo<span className="text-like">.</span>
        </h2>
        <p className="mt-6 max-w-sm text-sm leading-relaxed text-muted">
          Desliza, guarda y puntúa. Tu biblioteca crece con lo que te gusta, sin que nadie elija por ti.
        </p>
      </div>

      <div className="w-full max-w-md justify-self-center rounded-2xl border border-line bg-surface p-6 shadow-card ring-1 ring-white/[0.05] sm:p-8">
        <LoginForm />
      </div>
    </div>
  );
}
