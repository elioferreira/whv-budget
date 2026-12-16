import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_admin) redirect("/protected");

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center justify-between border-b border-zinc-800/80 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-50 sm:text-2xl">
            Painel Admin
          </h1>
          <p className="text-xs font-medium text-zinc-400">
            Gestão de usuários · {user.email}
          </p>
        </div>
        <Link
          href="/protected"
          className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
        >
          Voltar
        </Link>
      </header>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
        <p className="text-sm text-zinc-300">
          Aqui ficará a lista dos 3 usuários e a troca de senha.
        </p>
      </section>
    </main>
  );
}