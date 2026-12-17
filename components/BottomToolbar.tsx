"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Home,
  BarChart3,
  ReceiptText,
  Table2,
  MoreHorizontal,
  Shield,
  LogOut,
  ArrowUp,
} from "lucide-react";

type Props = {
  activeView: "dashboard" | "logger";
  onSelectDashboard: () => void;
  onSelectLogger: () => void;
  onScrollTo: (id: string) => void;
  pendingCount: number;
  isAdmin?: boolean;
};

export default function BottomToolbar({
  activeView,
  onSelectDashboard,
  onSelectLogger,
  onScrollTo,
  pendingCount,
  isAdmin = false,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+10px)] z-40 flex justify-center px-3">
      <div className="relative pointer-events-auto w-full max-w-[440px]">
        {/* MENU POPOVER */}
        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setMenuOpen(false)}
            />
            <div className="absolute bottom-full right-0 z-50 mb-3 w-48 overflow-hidden rounded-2xl border border-zinc-700/80 bg-zinc-900/95 p-1.5 shadow-2xl backdrop-blur-xl">
              {isAdmin && (
                <Link
                  href="/protected/admin"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/15"
                >
                  <Shield className="h-4 w-4" />
                  Painel Admin
                </Link>
              )}

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800"
              >
                <ArrowUp className="h-4 w-4 text-zinc-400" />
                Voltar ao topo
              </button>

              <form action="/auth/signout" method="post" className="w-full">
                <button
                  type="submit"
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-red-400 transition hover:bg-red-500/10"
                >
                  <LogOut className="h-4 w-4" />
                  Sair
                </button>
              </form>
            </div>
          </>
        )}

        {/* DOCK PILL */}
        <nav className="flex items-center justify-between gap-1 rounded-full border border-zinc-700/80 bg-zinc-900/90 px-2.5 py-2 shadow-[0_10px_35px_rgba(0,0,0,0.65)] backdrop-blur-xl">
          {/* Orçamento */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onSelectDashboard();
            }}
            className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition ${
              activeView === "dashboard"
                ? "bg-zinc-800/90 text-teal-300"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Home className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-semibold leading-none">Orçamento</span>
          </button>

          {/* Gráfico */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onSelectDashboard();
              setTimeout(() => onScrollTo("grafico-whv"), 80);
            }}
            className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-zinc-400 transition hover:text-zinc-200"
          >
            <BarChart3 className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-semibold leading-none">Gráfico</span>
          </button>

          {/* Anotar (Botão central destacado estilo C6 Assistant) */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onSelectLogger();
            }}
            className="relative -mt-5 flex shrink-0 flex-col items-center justify-center px-1"
          >
            <div
              className={`relative flex h-12 w-12 items-center justify-center rounded-full border-2 transition-all ${
                activeView === "logger"
                  ? "border-teal-300 bg-gradient-to-br from-teal-400 via-emerald-500 to-blue-600 shadow-[0_0_20px_rgba(45,212,191,0.75)] scale-105"
                  : "border-zinc-700/80 bg-gradient-to-br from-teal-500 via-emerald-600 to-blue-700 shadow-[0_0_16px_rgba(45,212,191,0.45)]"
              }`}
            >
              <ReceiptText className="h-5 w-5 text-white" />
              {pendingCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border border-zinc-900 bg-red-500 px-1 text-[10px] font-bold text-white">
                  {pendingCount}
                </span>
              )}
            </div>
            <span
              className={`mt-1 text-[10px] font-bold leading-none ${
                activeView === "logger" ? "text-teal-300" : "text-zinc-300"
              }`}
            >
              Anotar
            </span>
          </button>

          {/* Resumo */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onSelectDashboard();
              setTimeout(() => onScrollTo("tabela-mensal"), 80);
            }}
            className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-zinc-400 transition hover:text-zinc-200"
          >
            <Table2 className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-semibold leading-none">Resumo</span>
          </button>

          {/* Menu */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition ${
              menuOpen
                ? "bg-zinc-800/90 text-teal-300"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <MoreHorizontal className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-semibold leading-none">Menu</span>
          </button>
        </nav>
      </div>
    </div>
  );
}