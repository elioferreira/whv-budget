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

function NzWavingFlagBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-end overflow-hidden select-none"
    >
      <div className="relative h-[75vh] w-[95vw] max-w-[1100px] translate-x-[12%] opacity-20 blur-[1px] sm:opacity-25">
        <svg
          viewBox="0 0 900 450"
          className="h-full w-full"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            {/* Ondulação do tecido ao vento */}
            <filter id="nzClothWave" x="-15%" y="-15%" width="130%" height="130%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.012 0.045"
                numOctaves="2"
                seed="3"
                result="noise"
              >
                <animate
                  attributeName="baseFrequency"
                  dur="5.5s"
                  values="0.012 0.045;0.018 0.065;0.012 0.045"
                  repeatCount="indefinite"
                />
              </feTurbulence>
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale="22"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>

            {/* Sombra das dobras do pano */}
            <linearGradient id="nzFoldShade" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#000" stopOpacity="0.35" />
              <stop offset="12%" stopColor="#fff" stopOpacity="0.08" />
              <stop offset="28%" stopColor="#000" stopOpacity="0.28" />
              <stop offset="46%" stopColor="#fff" stopOpacity="0.1" />
              <stop offset="64%" stopColor="#000" stopOpacity="0.25" />
              <stop offset="82%" stopColor="#fff" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#000" stopOpacity="0.3" />
            </linearGradient>

            {/* Mastro metálico */}
            <linearGradient id="nzPoleGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#3f3f46" />
              <stop offset="45%" stopColor="#e4e4e7" />
              <stop offset="100%" stopColor="#27272a" />
            </linearGradient>
          </defs>

          <style>{`
            @keyframes nzFlagSway {
              0%, 100% { transform: rotate(0deg) skewY(0deg); }
              50% { transform: rotate(1.4deg) skewY(-1.2deg); }
            }
            .nz-sway-group {
              transform-origin: 110px 225px;
              animation: nzFlagSway 5.5s ease-in-out infinite;
            }
          `}</style>

          {/* Mastro */}
          <rect x="102" y="18" width="10" height="425" rx="4" fill="url(#nzPoleGrad)" />
          <circle cx="107" cy="18" r="9" fill="#fbbf24" />

          {/* Bandeira presa ao mastro */}
          <g className="nz-sway-group" filter="url(#nzClothWave)">
            {/* Fundo azul */}
            <rect x="110" y="70" width="660" height="330" fill="#00247d" />

            {/* Canton (Union Jack) */}
            <g transform="translate(110, 70)">
              <rect width="330" height="165" fill="#012169" />
              <path d="M0,0 L330,165 M330,0 L0,165" stroke="#fff" strokeWidth="28" />
              <path d="M0,0 L330,165 M330,0 L0,165" stroke="#c8102e" strokeWidth="12" />
              <path d="M165,0 V165 M0,82.5 H330" stroke="#fff" strokeWidth="56" />
              <path d="M165,0 V165 M0,82.5 H330" stroke="#c8102e" strokeWidth="32" />
            </g>

            {/* 4 estrelas vermelhas da Cruz do Sul */}
            <g fill="#c8102e" stroke="#fff" strokeWidth="4" strokeLinejoin="round">
              {/* Alpha */}
              <polygon
                points="0,-24 7,-8 24,-8 10,3 15,20 0,11 -15,20 -10,3 -24,-8 -7,-8"
                transform="translate(610, 130) scale(0.95)"
              />
              {/* Beta */}
              <polygon
                points="0,-24 7,-8 24,-8 10,3 15,20 0,11 -15,20 -10,3 -24,-8 -7,-8"
                transform="translate(505, 225) scale(0.85)"
              />
              {/* Gamma */}
              <polygon
                points="0,-24 7,-8 24,-8 10,3 15,20 0,11 -15,20 -10,3 -24,-8 -7,-8"
                transform="translate(610, 315) scale(0.95)"
              />
              {/* Delta */}
              <polygon
                points="0,-24 7,-8 24,-8 10,3 15,20 0,11 -15,20 -10,3 -24,-8 -7,-8"
                transform="translate(710, 250) scale(0.85)"
              />
            </g>

            {/* Sombra para dar volume de tecido */}
            <rect x="110" y="70" width="660" height="330" fill="url(#nzFoldShade)" />
          </g>
        </svg>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-zinc-950 p-4">
      {/* Bandeira da NZ balançando no mastro ao fundo */}
      <NzWavingFlagBackground />

      {/* Brilhos discretos para profundidade */}
      <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-teal-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 right-1/4 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />

      {/* Card de login */}
      <div className="whv-header-enter relative z-10 w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-2xl backdrop-blur-md sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="whv-flag mb-3">
            <NzFlagCircle className="h-14 w-14 shadow-lg" />
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-zinc-50">
            WHV <span className="text-emerald-400">Finance</span>
          </h1>
          <p className="mt-1 text-xs font-medium text-zinc-400">
            New Zealand • 2027/2028
          </p>

          <div className="mt-4 rounded-full border border-teal-500/25 bg-teal-500/10 px-3 py-1 text-[11px] font-semibold text-teal-300">
            Welcome again! Login to continue your financial planning.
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