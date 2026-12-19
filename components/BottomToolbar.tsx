"use client";

import {
  Home,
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

export default function BottomToolbar({
  activeView,
  onSelectView,
  pendingCount,
}: Props) {
  const tabClass = (active: boolean) =>
    `relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition-all duration-200 ${
      active
        ? "bg-white/15 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_10px_rgba(0,0,0,0.35)]"
        : "text-zinc-400 hover:text-zinc-200"
    }`;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+10px)] z-40 flex justify-center px-3">
      <div className="pointer-events-auto w-full max-w-[460px]">
        <nav className="flex items-center justify-between gap-0.5 rounded-full border border-white/10 bg-zinc-900/55 px-1.5 py-1.5 shadow-[0_10px_35px_rgba(0,0,0,0.6)] backdrop-blur-2xl backdrop-saturate-150">
          <button
            type="button"
            onClick={() => onSelectView("home")}
            className={tabClass(activeView === "home")}
          >
            <Home className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-semibold leading-none">Início</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectView("logger")}
            className={`relative ${tabClass(activeView === "logger")}`}
          >
            <div className="relative">
              <ReceiptText className="h-[19px] w-[19px]" />
              {pendingCount > 0 && (
                <span className="absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-white px-1 text-[9px] font-bold text-zinc-900 shadow">
                  {pendingCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-bold leading-none">Anotar</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectView("weeks")}
            className={tabClass(activeView === "weeks")}
          >
            <CalendarDays className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-semibold leading-none">Semanas</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectView("charts")}
            className={tabClass(activeView === "charts")}
          >
            <BarChart3 className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-semibold leading-none">Gráficos</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectView("wallet")}
            className={tabClass(activeView === "wallet")}
          >
            <Wallet className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-semibold leading-none">Carteira</span>
          </button>
        </nav>
      </div>
    </div>
  );
}