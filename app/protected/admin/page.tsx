import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import AdminPanel from "@/components/AdminPanel";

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

  // Busca nome e último acesso dos usuários via Admin API (se a chave estiver configurada)
  const userMeta: Record<string, { full_name?: string; last_sign_in_at?: string | null }> = {};

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;
    if (supabaseUrl && secretKey) {
      const adminClient = createAdminClient(supabaseUrl, secretKey);
      const { data } = await adminClient.auth.admin.listUsers();
      (data?.users ?? []).forEach((u) => {
        userMeta[u.id] = {
          full_name:
            (u.user_metadata?.full_name as string | undefined) ||
            (u.user_metadata?.name as string | undefined),
          last_sign_in_at: u.last_sign_in_at ?? null,
        };
      });
    }
  } catch {
    // Se falhar a listagem de metadata, o painel continua funcionando só com profiles
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-50 sm:text-2xl">
            Painel Admin
          </h1>
          <p className="text-xs font-medium text-zinc-400">
            WHV Finance · Gestão dos 3 usuários e senhas
          </p>
        </div>

        <Link
          href="/protected"
          className="rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
        >
          ← Voltar ao orçamento
        </Link>
      </header>

      <AdminPanel currentUserId={user.id} userMeta={userMeta} />
    </main>
  );
}