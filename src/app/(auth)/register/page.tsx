import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/register-form";
import { auth } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Crear cuenta",
  description: "Crea tu cuenta y empieza a guardar la música que te gusta.",
};

export default async function RegisterPage() {
  const session = await auth();
  if (session?.user?.id) redirect("/explorar");

  return (
    <div className="grid min-h-[72vh] items-center gap-12 lg:grid-cols-2">
      <div className="hidden lg:block">
        <h2 className="font-display text-6xl leading-[0.92] text-ink">
          Empieza
          <br />
          por una
          <br />
          canción.
        </h2>
      </div>

      <div className="w-full max-w-md justify-self-center rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8">
        <RegisterForm />
      </div>
    </div>
  );
}
