"use client";

import { useEffect, useState } from "react";

export default function BrandLogo({
  animate = true,
  large = false,
  showSubtitle = true,
}: {
  animate?: boolean;
  large?: boolean;
  showSubtitle?: boolean;
}) {
  const fullText = "WHVFinance";
  const [visibleCount, setVisibleCount] = useState(
    animate ? 0 : fullText.length,
  );
  const [subtitleIn, setSubtitleIn] = useState(!animate && showSubtitle);

  useEffect(() => {
    if (!animate) {
      setVisibleCount(fullText.length);
      setSubtitleIn(showSubtitle);
      return;
    }
    setVisibleCount(0);
    setSubtitleIn(false);
    let i = 0;
    const timer = setInterval(() => {
      i += 1;
      setVisibleCount(i);
      if (i >= fullText.length) {
        clearInterval(timer);
        if (showSubtitle) {
          setTimeout(() => setSubtitleIn(true), 120);
        }
      }
    }, 80);
    return () => clearInterval(timer);
  }, [animate, showSubtitle]);

  const shown = fullText.slice(0, visibleCount);
  const whvPart = shown.slice(0, 3);
  const financePart = shown.slice(3);

  return (
    <div className="inline-flex select-none flex-col items-stretch">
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

      {showSubtitle && (
        <div
          className="grid transition-all duration-500 ease-out"
          style={{
            gridTemplateRows: subtitleIn ? "1fr" : "0fr",
            opacity: subtitleIn ? 1 : 0,
          }}
        >
          <div className="overflow-hidden">
            <div
              className={`mt-0.5 flex w-full items-center justify-between font-medium leading-none tracking-[0.04em] transition-transform duration-500 ease-out ${
                large ? "text-xs sm:text-sm" : "text-[9.5px] sm:text-[10.5px]"
              }`}
              style={{
                transform: subtitleIn ? "translateY(0)" : "translateY(-100%)",
              }}
            >
              <span className="bg-gradient-to-b from-zinc-300 to-zinc-500 bg-clip-text text-transparent">
                New Zealand
              </span>
              <span className="text-zinc-500">•</span>
              <span className="bg-gradient-to-b from-zinc-300 to-zinc-500 bg-clip-text text-transparent">
                2027/2028
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
