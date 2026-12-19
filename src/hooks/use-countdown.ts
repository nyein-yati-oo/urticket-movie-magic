import { useEffect, useState } from "react";

/** Seconds left until `until` (ISO time), updated every second. 0 when passed or missing. */
export const useCountdown = (until: string | null | undefined) => {
  const calc = () => (until ? Math.max(0, Math.floor((new Date(until).getTime() - Date.now()) / 1000)) : 0);
  const [left, setLeft] = useState(calc);
  useEffect(() => {
    setLeft(calc());
    if (!until) return;
    const t = setInterval(() => setLeft(calc()), 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [until]);
  return left;
};

/** 125 -> "2:05" */
export const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
