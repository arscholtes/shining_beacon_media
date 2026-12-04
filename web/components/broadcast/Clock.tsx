"use client";

import { useEffect, useState } from "react";

const TIME = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });

/** The on-air clock, in Eastern time as the boards show it, ticking once a second; empty until the browser has the time. */
export function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const tick = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(tick);
  }, []);
  return <>{now ? `${TIME.format(now)} ET` : ""}</>;
}
