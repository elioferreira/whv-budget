import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import BudgetDashboard from "@/components/BudgetDashboard";
import Link from "next/link";

export const instant = false;

const APP_NAME = "KiwiBudget"; // troque para: "Orçamento NZ", "Grana Kiwi", "Rota NZ", etc.

function NzFlagCircle({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-label="Nova Zelândia" role="img">
      <defs>
        <clipPath id="nzCircle">
          <circle cx="30" cy="30" r="30" />
        </clipPath>
      </defs>
      <g clipPath="url(#nzCircle)">
        <rect width="60" height="60" fill="#00247d" />
        {/* Union Jack */}
        <g>
          <rect width="30" height="30" fill="#012169" />
          <path d="M0,0 L30,30 M30,0 L0,30" stroke="#fff" strokeWidth="6" />
          <path d="M0,0 L30,30 M30,0 L0,30" stroke="#c8102e" strokeWidth="2.5" />
          <path d="M15,0 V30 M0,15 H30" stroke="#fff" strokeWidth="10" />
          <path d="M15,0 V30 M0,15 H30" stroke="#c8102e" strokeWidth="6" />
        </g>
        {/* 4 estrelas vermelhas */}
        <g fill="#c8102e" stroke="#fff" strokeWidth="1">
          <circle cx="45" cy="15" r="2.6" />
          <circle cx="50" cy="30" r="2.2" />
          <circle cx="44" cy="43" r="2.6" />
          <circle cx="36" cy="32" r="2.1" />
        </g>
      </g>
      <circle cx="30" cy="30" r="29" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
    </svg>
  );
}

export default async function ProtectedPage() {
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

  const rawName =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split("@")[0] ||
    "Usuário";

  const displayName =
    rawName.charAt(0).toUpperCase() + rawName.slice(1).toLowerCase();

  const initial = displayName.charAt(0).toUpperCase();

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="whv-header-enter flex items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
        {/* Marca */}
        <div className="flex items-center gap-3">
          <div className="whv-flag shrink-0">
            <NzFlagCircle className="h-10 w-10 shadow-md" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-zinc-50 sm:text-2xl">
              {APP_NAME}
            </h1>
            <p className="text-xs font-medium text-zinc-400">
              Working Holiday · Nova Zelândia · 2027/2028
            </p>
          </div>
        </div>

        {/* Usuário + ações */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-2.5 rounded-full border border-zinc-800 bg-zinc-900/80 py-1 pl-1 pr-3 sm:flex">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
              {initial}
            </span>
            <span className="text-xs font-semibold text-zinc-200">{displayName}</span>
          </div>

          {profile?.is_admin && (
            <Link
              href="/protected/admin"
              className="whv-btn-lift rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              Admin
            </Link>
          )}

          <form action="/auth/signout" method="post">
            <button className="whv-btn-lift rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100">
              Sair
            </button>
          </form>
        </div>
      </header>

      <BudgetDashboard userId={user.id} />
    </main>
  );
}