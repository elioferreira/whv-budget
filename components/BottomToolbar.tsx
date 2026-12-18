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
    `flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition ${
      active
        ? "bg-teal-500/15 text-teal-600 dark:bg-zinc-800/90 dark:text-teal-300"
        : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
    }`;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+10px)] z-40 flex justify-center px-3">
      <div className="pointer-events-auto w-full max-w-[460px]">
        <nav className="flex items-center justify-between gap-0.5 rounded-full border border-zinc-200 bg-white/90 px-1.5 py-1.5 shadow-[0_10px_35px_rgba(0,0,0,0.18)] backdrop-blur-xl dark:border-zinc-700/80 dark:bg-zinc-900/90 dark:shadow-[0_10px_35px_rgba(0,0,0,0.65)]">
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
              <ReceiptText className="h-[18px] w-[18px]" />
              {pendingCount > 0 && (
                <span className="absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-teal-500 px-1 text-[9px] font-bold text-white dark:text-zinc-950">
                  {pendingCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-semibold leading-none">Anotar</span>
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