"use client";

import { useEffect, useState } from "react";
import { LoginForm } from "@/components/login-form";

function BrandLogo({ large = true }: { large?: boolean }) {
  const fullText = "WHVFinance";
  const [visibleCount, setVisibleCount] = useState(0);

  useEffect(() => {
    setVisibleCount(0);
    let i = 0;
    const timer = setInterval(() => {
      i += 1;
      setVisibleCount(i);
      if (i >= fullText.length) clearInterval(timer);
    }, 80);
    return () => clearInterval(timer);
  }, []);

  const shown = fullText.slice(0, visibleCount);
  const whvPart = shown.slice(0, 3);
  const financePart = shown.slice(3);

  return (
    <div className="inline-flex select-none flex-col items-center">
      <div
        className={`flex items-baseline whitespace-nowrap leading-none tracking-[-0.02em] ${
          large ? "text-4xl sm:text-5xl" : "text-[22px] sm:text-[26px]"
        }`}
      >
        <span className="bg-gradient-to-b from-zinc-50 via-zinc-300 to-zinc-500 bg-clip-text font-extrabold text-transparent">
          {whvPart}
        </span>
        <span className="bg-gradient-to-b from-zinc-200 via-zinc-400 to-zinc-600 bg-clip-text font-light text-transparent">
          {financePart}
        </span>
        {visibleCount < fullText.length && (
          <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-zinc-300 align-middle" />
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-zinc-950 p-4">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-teal-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 right-1/4 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="whv-header-enter relative z-10 w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-2xl sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-2">
            <BrandLogo large />
          </div>

          <p className="mt-3 text-sm text-zinc-400">
            Login to continue your financial planning.
          </p>
        </div>

        <LoginForm />
      </div>
    </main>
  );
}