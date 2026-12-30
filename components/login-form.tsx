"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export function LoginForm({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    setIsLoading(true);
    setError(null);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      router.push("/protected");
      router.refresh();
    } catch (error: unknown) {
      setError(
        error instanceof Error
          ? error.message
          : "Não foi possível entrar. Verifique e-mail e senha."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass =
    "mt-1.5 w-full rounded-lg border border-zinc-700/80 bg-zinc-950/70 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 transition focus:border-teal-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 focus:ring-2 focus:ring-teal-500/20";

  return (
    <div className={cn("flex flex-col gap-5", className)} {...props}>
      <form onSubmit={handleLogin} className="space-y-4">
        <div className="space-y-1">
          <label htmlFor="email" className="text-xs font-medium text-zinc-300">
            E-mail
          </label>
          <input
            id="email"
            type="email"
            placeholder="seu@email.com"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="text-xs font-medium text-zinc-300">
              Senha
            </label>
            <Link
              href="/auth/forgot-password"
              className="text-[11px] text-teal-400 transition hover:text-teal-300"
            >
              Esqueceu a senha?
            </Link>
          </div>
          <input
            id="password"
            type="password"
            placeholder="••••••••"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="flex h-10 w-full items-center justify-center rounded-xl border border-teal-500/40 bg-teal-950/60 px-4 text-sm font-semibold text-teal-200 transition hover:bg-teal-900/60 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? "Entrando..." : "Entrar no app"}
        </button>
      </form>

      <div className="border-t border-zinc-800 pt-4 text-center text-xs text-zinc-400">
        Ainda não tem acesso?{" "}
        <Link
          href="/auth/sign-up"
          className="font-medium text-teal-400 hover:text-teal-300"
        >
          Criar conta
        </Link>
      </div>
    </div>
  );
}