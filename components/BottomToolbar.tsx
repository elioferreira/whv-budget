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
    `relative flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl py-2 transition-all duration-200 ${
      active
        ? "bg-white/15 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_4px_12px_rgba(0,0,0,0.35)]"
        : "text-zinc-400 hover:text-zinc-200"
    }`;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(env(safe-area-inset-bottom),8px)] pt-2">
      <div className="pointer-events-auto w-full max-w-[480px]">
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
      </div>
    </div>
  );
}