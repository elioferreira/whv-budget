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
          className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-1 rounded-[30px] border border-zinc-700/70 bg-zinc-900/85 px-2.5 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl"
          aria-label="Navegação principal"
        >
          {NAV_ITEMS.map(({ key, label, Icon }) => {
            const isActive = activeView === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectView(key)}
                className={`relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-2.5 text-[11px] font-semibold transition ${
                  isActive
                    ? "bg-zinc-700/80 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon
                  className={`h-[21px] w-[21px] ${
                    isActive ? "text-white" : "text-zinc-400"
                  }`}
                />
                <span className="truncate leading-none">{label}</span>
                {key === "logger" && pendingCount > 0 && (
                  <span className="absolute right-1.5 top-1 inline-flex min-w-[15px] items-center justify-center rounded-full bg-zinc-200 px-1 text-[9px] font-bold text-zinc-900">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </>
  );
}
