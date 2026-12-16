import { LoginForm } from "@/components/login-form";

function NzFlagCircle({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-label="Nova Zelândia" role="img">
      <defs>
        <clipPath id="nzLoginCircle">
          <circle cx="30" cy="30" r="30" />
        </clipPath>
      </defs>
      <g clipPath="url(#nzLoginCircle)">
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
      <circle cx="30" cy="30" r="29" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
    </svg>
  );
}

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-zinc-950 p-4">
      {/* Brilho de fundo discreto */}
      <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-teal-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 right-1/4 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="whv-header-enter relative w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-2xl sm:p-8">
        {/* Marca / Boas-vindas */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="whv-flag mb-3">
            <NzFlagCircle className="h-14 w-14 shadow-lg" />
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-zinc-50">
            Budget WHV <span className="text-zinc-500">-</span>{" "}
            <span className="text-emerald-400">NZ</span>
          </h1>
          <p className="mt-1 text-xs font-medium text-zinc-400">
            Working Holiday · Nova Zelândia · 2027/2028
          </p>

          <div className="mt-4 rounded-full border border-teal-500/25 bg-teal-500/10 px-3 py-1 text-[11px] font-semibold text-teal-300">
            Bem-vindo de volta 👋
          </div>
          <p className="mt-2 text-sm text-zinc-400">
            Entre para acessar seu planejamento financeiro.
          </p>
        </div>

        <LoginForm />
      </div>
    </main>
  );
}