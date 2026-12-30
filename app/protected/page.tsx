import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import BudgetDashboard from "@/components/BudgetDashboard";

export default async function ProtectedPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin, full_name")
    .eq("id", user.id)
    .maybeSingle();

  const profileName = (profile?.full_name ?? "").trim();
  const rawName =
    profileName ||
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split("@")[0] ||
    "Usuário";

  const displayName =
    rawName.charAt(0).toUpperCase() + rawName.slice(1).toLowerCase();

  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-6">
      <BudgetDashboard
        userId={user.id}
        isAdmin={profile?.is_admin === true}
        displayName={displayName}
      />
    </main>
  );
}