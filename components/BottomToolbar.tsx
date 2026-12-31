"use client";

import { Home, NotebookPen, CalendarDays, BarChart3, Wallet } from "lucide-react";

export type AppView = "home" | "logger" | "weeks" | "charts" | "wallet";

type Props = {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  pendingCount?: number;
};

const NAV_ITEMS: {
  key: AppView;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "home", label: "Início", Icon: Home },
  { key: "logger", label: "Anotar", Icon: NotebookPen },
  { key: "weeks", label: "Semanas", Icon: CalendarDays },
  { key: "charts", label: "Gráficos", Icon: BarChart3 },
  { key: "wallet", label: "Carteira", Icon: Wallet },
];

export default function BottomToolbar({
  activeView,
  onSelectView,
  pendingCount = 0,
}: Props) {
  return (
    <>
      <div
        aria-hidden="true"
        className="whv-toolbar-fade pointer-events-none fixed inset-x-0 bottom-0 z-40 h-28 bg-gradient-to-t from-[#09090b] via-[#09090b]/92 to-transparent"
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3"
        style={{ paddingBottom: "max(env(safe-area-inset-bottom, 0px), 12px)" }}
      >
        <nav
          className="pointer-events-auto flex w-full max-w-sm items-center justify-between gap-1 rounded-2xl border border-zinc-800/90 bg-zinc-900/90 p-1 shadow-[0_16px_40px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl"
          aria-label="Navegação principal"
        >
          {NAV_ITEMS.map(({ key, label, Icon }) => {
            const isActive = activeView === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectView(key)}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex min-h-[42px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-teal-500/40 ${
                  isActive
                    ? "bg-gradient-to-b from-teal-500/25 to-teal-500/10 text-teal-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_2px_10px_rgba(20,184,166,0.18)]"
                    : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
                }`}
              >
                <span className="relative inline-flex">
                  <Icon
                    className={`h-[18px] w-[18px] transition ${
                      isActive ? "text-teal-300" : "text-zinc-400"
                    }`}
                  />
                  {key === "logger" && pendingCount > 0 && (
                    <span className="whv-nav-badge absolute -right-2.5 -top-1.5 inline-flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-teal-400 px-1 text-[9px] font-bold leading-none text-zinc-950 shadow-[0_0_0_2px_#18181b] ring-0">
                      {pendingCount}
                    </span>
                  )}
                </span>
                <span className="truncate leading-none">{label}</span>
                {isActive && (
                  <span className="absolute -bottom-0.5 h-[3px] w-5 rounded-full bg-teal-400/80" />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
}
