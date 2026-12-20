import { useEffect, useState } from "react";

export function expiryText(epoch) {
  if (!epoch) return "";
  return new Date(Number(epoch) * 1000).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

export function useExpired(epoch) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!epoch) return;
    let timeout;
    function schedule() {
      const wait = Number(epoch) * 1000 - Date.now();
      if (wait > 0) timeout = setTimeout(schedule, Math.min(wait, 86400000));
      else tick((n) => n + 1);
    }
    schedule();
    return () => clearTimeout(timeout);
  }, [epoch]);
  return !!epoch && Date.now() >= Number(epoch) * 1000;
}
