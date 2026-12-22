"use client";

import { useEffect, useRef, useState } from "react";
import {
  Home,
  ReceiptText,
  CalendarDays,
  BarChart3,
  Wallet,
  ChevronLeft,
} from "lucide-react";

export type AppView = "home" | "logger" | "weeks" | "charts" | "wallet";

type Props = {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  pendingCount: number;
};

function SolidHomeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M11.47 2.53a.75.75 0 0 1 1.06 0l8.5 8.5a.75.75 0 0 1-1.06 1.06L19 11.06V19a2 2 0 0 1-2 2h-3.25v-5.5a1.75 1.75 0 0 0-3.5 0V21H7a2 2 0 0 1-2-2v-7.94l-.97.97a.75.75 0 1 1-1.06-1.06l8.5-8.5Z"
      />
    </svg>
  );
}

export default function BottomToolbar({
  activeView,
  onSelectView,
  pendingCount,
}: Props) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const lastScrollY = useRef(0);

  useEffect(() => {
    lastScrollY.current = window.scrollY;

    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const diff = currentScrollY - lastScrollY.current;

      if (Math.abs(diff) < 6) return;

      if (currentScrollY > 40 && diff > 0) {
        // Descendo a tela -> recolhe para o canto esquerdo
        setIsCollapsed(true);
      } else if (diff < 0 || currentScrollY <= 20) {
        // Subindo a tela ou perto do topo -> expande novamente
        setIsCollapsed(false);
      }

      lastScrollY.current = currentScrollY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const tabClass = (active: boolean) =>
    `relative flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl py-2 transition-all duration-200 ${
      active
        ? "bg-white/15 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_4px_12px_rgba(0,0,0,0.35)]"
        : "text-zinc-400 hover:text-zinc-200"
    }`;

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 flex px-3 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 transition-all duration-300 ease-out ${
        isCollapsed ? "justify-start pl-4" : "justify-center"
      }`}
    >
      <div
        className={`pointer-events-auto transition-all duration-300 ease-out ${
          isCollapsed ? "w-auto" : "w-full max-w-[480px]"
        }`}
      >
        {isCollapsed ? (
          /* Estado recolhido no canto esquerdo (segunda imagem) */
          <div className="relative flex items-center">
            <button
              type="button"
              onClick={() => setIsCollapsed(false)}
              aria-label="Expandir menu"
              className="absolute -left-2 top-1/2 z-20 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-950/85 text-white/90 shadow-[0_4px_12px_rgba(0,0,0,0.6)] backdrop-blur-md active:scale-90"
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.5} />
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectView("home");
                setIsCollapsed(false);
              }}
              aria-label="Início"
              className="flex h-[68px] w-[68px] items-center justify-center rounded-full border border-white/15 bg-zinc-900/65 shadow-[0_14px_44px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-2xl backdrop-saturate-150 transition-transform active:scale-95"
            >
              <SolidHomeIcon className="h-7 w-7 text-white" />
            </button>
          </div>
        ) : (
          /* Estado expandido: exatamente o design original */
          <nav className="flex items-center justify-between gap-1 rounded-[30px] border border-white/15 bg-zinc-900/50 px-2 py-2.5 shadow-[0_14px_44px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-2xl backdrop-saturate-150">
            <button
              type="button"
              onClick={() => onSelectView("home")}
              className={tabClass(activeView === "home")}
            >
              <Home className="h-[22px] w-[22px]" />
              <span className="text-[11px] font-semibold leading-none">Início</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectView("logger")}
              className={`relative ${tabClass(activeView === "logger")}`}
            >
              <div className="relative">
                <ReceiptText className="h-[22px] w-[22px]" />
                {pendingCount > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-white px-1 text-[9px] font-bold text-zinc-900 shadow">
                    {pendingCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-bold leading-none">Anotar</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectView("weeks")}
              className={tabClass(activeView === "weeks")}
            >
              <CalendarDays className="h-[22px] w-[22px]" />
              <span className="text-[11px] font-semibold leading-none">Semanas</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectView("charts")}
              className={tabClass(activeView === "charts")}
            >
              <BarChart3 className="h-[22px] w-[22px]" />
              <span className="text-[11px] font-semibold leading-none">Gráficos</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectView("wallet")}
              className={tabClass(activeView === "wallet")}
            >
              <Wallet className="h-[22px] w-[22px]" />
              <span className="text-[11px] font-semibold leading-none">Carteira</span>
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}