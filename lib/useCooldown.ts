import { useCallback, useEffect, useState } from "react";

/**
 * Cuenta regresiva para limitar reenvíos (p. ej. el correo con el código).
 * `start()` la arranca; `left` son los segundos que faltan (0 = se puede volver a enviar).
 */
export function useCooldown(seconds = 30) {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until <= now) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until, now]);
  const start = useCallback(() => { const t = Date.now(); setNow(t); setUntil(t + seconds * 1000); }, [seconds]);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  return { left, start, active: left > 0 };
}
