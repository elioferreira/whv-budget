"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ReceiptText,
  CalendarDays,
  BarChart3,
  Wallet,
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

      // Evita oscilações muito pequenas
      if (Math.abs(diff) < 8) return;

      if (currentScrollY > 40 && diff > 0) {
        // Descendo a tela -> recolhe
        setIsCollapsed(true);
      } else if (diff < 0 || currentScrollY <= 20) {
        // Subindo a tela ou perto do topo -> expande
        setIsCollapsed(false);
      }

      lastScrollY.current = currentScrollY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleHomeClick = () => {
    if (isCollapsed) {
      setIsCollapsed(false);
    }
    onSelectView("home");
  };

  const iconClass = (active: boolean) =>
    `relative flex h-11 w-11 items-center justify-center rounded-full transition-all duration-200 ${
      active
        ? "text-white scale-105"
        : "text-white/65 hover:text-white active:scale-95"
    }`;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(env(safe-area-inset-bottom),14px)] pt-2">
      <div className="pointer-events-auto relative flex items-center justify-center">
        {/* Botão "<" na lateral esquerda */}
        <button
          type="button"
          onClick={() => setIsCollapsed((prev) => !prev)}
          aria-label={isCollapsed ? "Expandir menu" : "Recolher menu"}
          className="absolute -left-1.5 top-1/2 z-20 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-zinc-950/85 text-white/90 shadow-[0_4px_12px_rgba(0,0,0,0.6)] backdrop-blur-md transition-transform active:scale-90"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
        </button>

        {/* Container principal: alterna entre pílula e círculo */}
        <nav
          className={`relative flex items-center overflow-hidden border border-white/15 bg-zinc-950/75 shadow-[0_14px_44px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-2xl backdrop-saturate-150 transition-all duration-300 ease-out ${
            isCollapsed
              ? "h-[68px] w-[68px] rounded-full"
              : "h-[68px] w-[320px] rounded-full px-4"
          }`}
        >
          {/* Estado Recolhido: apenas ícone da casa centralizado */}
          <button
            type="button"
            onClick={handleHomeClick}
            aria-label="Início"
            className={`absolute inset-0 flex items-center justify-center transition-all duration-200 ${
              isCollapsed
                ? "pointer-events-auto scale-100 opacity-100"
                : "pointer-events-none scale-75 opacity-0"
            }`}
          >
            <div className="relative">
              <SolidHomeIcon className="h-7 w-7 text-white drop-shadow-[0_2px_6px_rgba(255,255,255,0.15)]" />
              {(pendingCount > 0 || activeView === "home") && (
                <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.9)] ring-2 ring-zinc-950" />
              )}
            </div>
          </button>

          {/* Estado Expandido: 5 ícones distribuídos */}
          <div
            className={`flex w-full items-center justify-between transition-all duration-200 ${
              isCollapsed
                ? "pointer-events-none scale-95 opacity-0"
                : "pointer-events-auto scale-100 opacity-100"
            }`}
          >
            {/* Início */}
            <button
              type="button"
              onClick={handleHomeClick}
              className={iconClass(activeView === "home")}
              aria-label="Início"
            >
              <div className="relative">
                <SolidHomeIcon className="h-[24px] w-[24px]" />
                {(pendingCount > 0 || activeView === "home") && (
                  <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.9)] ring-2 ring-zinc-950" />
                )}
              </div>
            </button>

            {/* Anotar */}
            <button
              type="button"
              onClick={() => onSelectView("logger")}
              className={iconClass(activeView === "logger")}
              aria-label="Anotar"
            >
              <div className="relative">
                <ReceiptText className="h-[23px] w-[23px]" strokeWidth={2.1} />
                {pendingCount > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-500 px-1 text-[9px] font-bold text-white shadow ring-2 ring-zinc-950">
                    {pendingCount}
                  </span>
                )}
              </div>
            </button>

            {/* Semanas */}
            <button
              type="button"
              onClick={() => onSelectView("weeks")}
              className={iconClass(activeView === "weeks")}
              aria-label="Semanas"
            >
              <CalendarDays className="h-[23px] w-[23px]" strokeWidth={2.1} />
            </button>

            {/* Gráficos */}
            <button
              type="button"
              onClick={() => onSelectView("charts")}
              className={iconClass(activeView === "charts")}
              aria-label="Gráficos"
            >
              <BarChart3 className="h-[23px] w-[23px]" strokeWidth={2.1} />
            </button>

            {/* Carteira */}
            <button
              type="button"
              onClick={() => onSelectView("wallet")}
              className={iconClass(activeView === "wallet")}
              aria-label="Carteira"
            >
              <Wallet className="h-[23px] w-[23px]" strokeWidth={2.1} />
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}