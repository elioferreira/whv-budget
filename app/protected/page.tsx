import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import BudgetDashboard from "@/components/BudgetDashboard";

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
        <g>
          <rect width="30" height="30" fill="#012169" />
          <path d="M0,0 L30,30 M30,0 L0,30" stroke="#fff" strokeWidth="6" />
          <path d="M0,0 L30,30 M30,0 L0,30" stroke="#c8102e" strokeWidth="2.5" />
          <path d="M15,0 V30 M0,15 H30" stroke="#fff" strokeWidth="10" />
          <path d="M15,0 V30 M0,15 H30" stroke="#c8102e" strokeWidth="6" />
        </g>
        <g fill="#c8102e" stroke="#fff" strokeWidth="1">
          <circle cx="45" cy="15" r="2.6" />
          <circle cx="50" cy="30" r="2.2" />
          <circle cx="44" cy="43" r="2.6" />
          <circle cx="36" cy="32" r="2.1" />
        </g>
      </g>
      <circle cx="30" cy="30" r="29" fill="none" stroke="rgba(128,128,128,0.25)" strokeWidth="2" />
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

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="whv-header-enter flex items-center justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800/80">
        <div className="flex items-center gap-3">
          <div className="whv-flag shrink-0">
            <NzFlagCircle className="h-10 w-10 shadow-md" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-2xl">
              WHV Finance
            </h1>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              New Zealand • 2027/2028
            </p>
          </div>
        </div>

        <div className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">
          Hello! {displayName}
        </div>
      </header>

      <BudgetDashboard userId={user.id} isAdmin={profile?.is_admin === true} />
    </main>
  );
}