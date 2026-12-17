"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Home,
  BarChart3,
  ReceiptText,
  Wallet,
  MoreHorizontal,
  Shield,
  LogOut,
  ArrowUp,
  Sun,
  Moon,
} from "lucide-react";

export type AppView = "dashboard" | "charts" | "logger" | "wallet";

type Props = {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  pendingCount: number;
  isAdmin?: boolean;
};

export default function BottomToolbar({
  activeView,
  onSelectView,
  pendingCount,
  isAdmin = false,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const saved = localStorage.getItem("whv:theme");
    if (saved === "light" || saved === "dark") {
      setTheme(saved);
    } else {
      setTheme(document.documentElement.classList.contains("light") ? "light" : "dark");
    }
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem("whv:theme", next);
    } catch {
      // ignora
    }
    const root = document.documentElement;
    if (next === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.remove("dark");
      root.classList.add("light");
    }
    setMenuOpen(false);
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+10px)] z-40 flex justify-center px-3">
      <div className="relative pointer-events-auto w-full max-w-[440px]">
        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setMenuOpen(false)}
            />
            <div className="absolute bottom-full right-0 z-50 mb-3 w-52 overflow-hidden rounded-2xl border border-zinc-200 bg-white/95 p-1.5 shadow-2xl backdrop-blur-xl dark:border-zinc-700/80 dark:bg-zinc-900/95">
              {isAdmin && (
                <Link
                  href="/protected/admin"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                >
                  <Shield className="h-4 w-4" />
                  Painel Admin
                </Link>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {theme === "dark" ? (
                  <>
                    <Sun className="h-4 w-4 text-amber-500 dark:text-amber-300" />
                    Modo claro
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4 text-indigo-600" />
                    Modo escuro
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <ArrowUp className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                Voltar ao topo
              </button>

              <form action="/auth/signout" method="post" className="w-full">
                <button
                  type="submit"
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-red-600 transition hover:bg-red-500/10 dark:text-red-400"
                >
                  <LogOut className="h-4 w-4" />
                  Sair
                </button>
              </form>
            </div>
          </>
        )}

        <nav className="flex items-center justify-between gap-1 rounded-full border border-zinc-200 bg-white/90 px-2 py-1.5 shadow-[0_10px_35px_rgba(0,0,0,0.18)] backdrop-blur-xl dark:border-zinc-700/80 dark:bg-zinc-900/90 dark:shadow-[0_10px_35px_rgba(0,0,0,0.65)]">
          {/* Orçamento */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onSelectView("dashboard");
            }}
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition ${
              activeView === "dashboard"
                ? "bg-teal-500/15 text-teal-600 dark:bg-zinc-800/90 dark:text-teal-300"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <Home className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-semibold leading-none">Orçamento</span>
          </button>

          {/* Gráficos */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onSelectView("charts");
            }}
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition ${
              activeView === "charts"
                ? "bg-teal-500/15 text-teal-600 dark:bg-zinc-800/90 dark:text-teal-300"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <BarChart3 className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-semibold leading-none">Gráficos</span>
          </button>

          {/* Anotar */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onSelectView("logger");
            }}
            className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition ${
              activeView === "logger"
                ? "bg-teal-500/15 text-teal-600 ring-1 ring-teal-500/40 dark:text-teal-300"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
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

          {/* Carteira */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onSelectView("wallet");
            }}
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition ${
              activeView === "wallet"
                ? "bg-teal-500/15 text-teal-600 dark:bg-zinc-800/90 dark:text-teal-300"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <Wallet className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-semibold leading-none">Carteira</span>
          </button>

          {/* Menu */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 transition ${
              menuOpen
                ? "bg-teal-500/15 text-teal-600 dark:bg-zinc-800/90 dark:text-teal-300"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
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