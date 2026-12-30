"use client";

import { useEffect, useState } from "react";
import { formatDisplay, parseNumber } from "@/lib/number";

export default function NumberInput({
  value,
  onChange,
  className = "",
  mode = "currency",
  disabled = false,
}: {
  value: number;
  onChange: (val: number) => void;
  className?: string;
  mode?: "currency" | "percent" | "integer";
  disabled?: boolean;
}) {
  const [text, setText] = useState(() => formatDisplay(value, mode));

  useEffect(() => {
    const parsed = parseNumber(text);
    if (parsed !== value) setText(formatDisplay(value, mode));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, mode]);

  const allowDecimals = mode !== "integer";

  return (
    <input
      type="text"
      inputMode={allowDecimals ? "decimal" : "numeric"}
      placeholder={mode === "currency" ? "0,00" : "0"}
      value={text}
      disabled={disabled}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        let val = e.target.value;
        if (!allowDecimals) val = val.replace(/[^0-9]/g, "");
        else val = val.replace(/[^0-9.,-]/g, "");
        setText(val);
        onChange(parseNumber(val));
      }}
      onBlur={() => {
        const num = parseNumber(text);
        setText(formatDisplay(num, mode));
        onChange(num);
      }}
      className={className}
    />
  );
}
